import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig, AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, Sparkles, Loader2 } from 'lucide-react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import WelcomeScreen from './components/WelcomeScreen'
import MessageBubble from './components/MessageBubble'
import ThinkingIndicator from './components/ThinkingIndicator'
import ChatInput from './components/ChatInput'
import AuthScreen from './components/AuthScreen'
import SessionsModal from './components/SessionsModal'
import KnowledgeModal from './components/KnowledgeModal'
import { useAuth } from './context/AuthContext'
import { fetchRagDocuments } from './api/ragApi'
import {
  checkBackendHealth,
  clearAllUserConversations,
  deleteConversationById,
  fetchConversationById,
  fetchConversations,
  sendChatQuery,
} from './api/chatApi'
import {
  createId,
  deriveTitleFromQuery,
  loadTheme,
  saveTheme,
} from './utils/storage'

export default function App() {
  const { user, isAuthenticated, isBootstrapping, logout, logoutAll, forceSignOut } = useAuth()
  const [theme, setTheme] = useState(() => loadTheme())
  const [conversations, setConversations] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [loadingChatId, setLoadingChatId] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )
  const [sessionsModalOpen, setSessionsModalOpen] = useState(false)
  const [knowledgeModalOpen, setKnowledgeModalOpen] = useState(false)
  const [ragDocs, setRagDocs] = useState([])
  const [ragTotalChunks, setRagTotalChunks] = useState(0)
  const [ragEmbeddingModel, setRagEmbeddingModel] = useState('gemini-embedding-001')
  const [isLoadingRagDocs, setIsLoadingRagDocs] = useState(false)
  const [useRag, setUseRag] = useState(true)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [backendStatus, setBackendStatus] = useState('checking')
  const [redisStatus, setRedisStatus] = useState('memory-fallback')
  const [chatRateLimit, setChatRateLimit] = useState(null)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [showScrollBottom, setShowScrollBottom] = useState(false)

  const scrollContainerRef = useRef(null)
  const bottomAnchorRef = useRef(null)
  const abortControllerRef = useRef(null)

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  )

  const messages = activeConversation?.messages ?? []

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    saveTheme(theme)
  }, [theme])

  // Check backend health (+ Redis status)
  const verifyHealth = useCallback(async () => {
    setBackendStatus('checking')
    const result = await checkBackendHealth()
    setBackendStatus(result.ok && result.database !== 'disconnected' ? 'online' : 'offline')
    if (result.ok && result.redis) {
      setRedisStatus(result.redis)
    }
  }, [])

  // Tick rate-limit cooldown countdown when active
  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldownSeconds])

  useEffect(() => {
    verifyHealth()
  }, [verifyHealth])

  // Load full messages for a specific conversation from MongoDB
  const loadConversationMessages = useCallback(async (chatId) => {
    if (!chatId || chatId.startsWith('temp-')) return
    setLoadingChatId(chatId)
    try {
      const full = await fetchConversationById(chatId)
      if (!full) return
      setConversations((prev) =>
        prev.map((c) =>
          c.id === chatId ? { ...c, ...full, messagesLoaded: true } : c
        )
      )
    } catch (err) {
      console.error('Failed to load conversation:', err)
    } finally {
      setLoadingChatId((current) => (current === chatId ? null : current))
    }
  }, [])

  // Fetch signed-in user's RAG Knowledge Base documents
  const refreshRagDocs = useCallback(async () => {
    if (!user?.id) return
    setIsLoadingRagDocs(true)
    try {
      const data = await fetchRagDocuments()
      setRagDocs(Array.isArray(data?.documents) ? data.documents : [])
      setRagTotalChunks(data?.totalChunks ?? 0)
      if (data?.embeddingModel) setRagEmbeddingModel(data.embeddingModel)
    } catch (err) {
      console.error('Failed to load RAG documents:', err)
    } finally {
      setIsLoadingRagDocs(false)
    }
  }, [user?.id])

  // Load user's saved conversations from MongoDB on sign-in / session restore
  useEffect(() => {
    if (!user?.id) {
      abortControllerRef.current?.abort()
      setConversations([])
      setActiveId(null)
      setLoadingChatId(null)
      setInput('')
      setIsLoading(false)
      setSessionsModalOpen(false)
      setKnowledgeModalOpen(false)
      setRagDocs([])
      setRagTotalChunks(0)
      setChatRateLimit(null)
      setCooldownSeconds(0)
      return
    }

    refreshRagDocs()

    let cancelled = false
    ;(async () => {
      try {
        const list = await fetchConversations()
        if (cancelled) return
        const mapped = list.map((c) => ({ ...c, messages: [], messagesLoaded: false }))
        setConversations(mapped)
        if (mapped.length > 0) {
          setActiveId(mapped[0].id)
          loadConversationMessages(mapped[0].id)
        } else {
          setActiveId(null)
        }
      } catch (err) {
        console.error('Failed to fetch conversations:', err)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user?.id, loadConversationMessages, refreshRagDocs])

  // Scroll helper
  const scrollToBottom = useCallback((behavior = 'smooth') => {
    bottomAnchorRef.current?.scrollIntoView({ behavior, block: 'end' })
  }, [])

  useEffect(() => {
    if (messages.length > 0 || isLoading) {
      scrollToBottom('smooth')
    }
  }, [messages.length, isLoading, scrollToBottom])

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBottom(distanceFromBottom > 180)
  }, [])

  const closeSidebarOnMobile = () => {
    if (window.innerWidth < 1024) {
      setSidebarOpen(false)
    }
  }

  const handleNewChat = () => {
    if (isLoading) {
      abortControllerRef.current?.abort()
    }
    setActiveId(null)
    setInput('')
    closeSidebarOnMobile()
  }

  const handleSelectConversation = (id) => {
    if (isLoading) {
      abortControllerRef.current?.abort()
    }
    setActiveId(id)
    closeSidebarOnMobile()

    const target = conversations.find((c) => c.id === id)
    if (target && !target.messagesLoaded) {
      loadConversationMessages(id)
    }
  }

  const handleDeleteConversation = async (id) => {
    const prevList = conversations
    const prevActive = activeId

    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      if (activeId === id) {
        const nextId = next[0]?.id ?? null
        setActiveId(nextId)
        if (nextId && !next[0].messagesLoaded) {
          loadConversationMessages(nextId)
        }
      }
      return next
    })

    if (!id.startsWith('temp-')) {
      try {
        await deleteConversationById(id)
      } catch (err) {
        console.error('Delete conversation failed:', err)
        setConversations(prevList)
        setActiveId(prevActive)
      }
    }
  }

  const handleClearAll = async () => {
    if (isLoading) {
      abortControllerRef.current?.abort()
    }
    const prevList = conversations
    const prevActive = activeId
    setConversations([])
    setActiveId(null)

    try {
      await clearAllUserConversations()
    } catch (err) {
      console.error('Clear conversations failed:', err)
      setConversations(prevList)
      setActiveId(prevActive)
    }
  }

  const handleLogout = async () => {
    abortControllerRef.current?.abort()
    setSessionsModalOpen(false)
    await logout()
  }

  const handleLogoutAll = async () => {
    abortControllerRef.current?.abort()
    setSessionsModalOpen(false)
    await logoutAll()
  }

  const sendQuery = useCallback(
    async (rawQuery, options = {}) => {
      const query = rawQuery.trim()
      if (!query || isLoading) return

      const existingId = options.conversationId ?? activeId
      const isExistingPersisted = Boolean(
        existingId && !existingId.startsWith('temp-') && conversations.some((c) => c.id === existingId)
      )

      const tempUserMsgId = `temp-user-${createId()}`
      const tempConvId = isExistingPersisted ? existingId : `temp-conv-${createId()}`
      const optimisticUserMsg = {
        id: tempUserMsgId,
        role: 'user',
        content: query,
        createdAt: new Date().toISOString(),
      }

      if (!isExistingPersisted) {
        const tempConv = {
          id: tempConvId,
          title: deriveTitleFromQuery(query),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messageCount: 1,
          lastMessagePreview: query.slice(0, 120),
          messages: [optimisticUserMsg],
          messagesLoaded: true,
        }
        setConversations((prev) => [tempConv, ...prev])
        setActiveId(tempConvId)
      } else if (!options.skipUserAppend) {
        setConversations((prev) =>
          prev
            .map((c) => {
              if (c.id !== existingId) return c
              const nextTitle =
                (c.messages?.length ?? 0) === 0 ? deriveTitleFromQuery(query) : c.title
              return {
                ...c,
                title: nextTitle,
                updatedAt: new Date().toISOString(),
                lastMessagePreview: query.slice(0, 120),
                messages: [...(c.messages || []), optimisticUserMsg],
                messagesLoaded: true,
              }
            })
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        )
      }

      setInput('')
      setIsLoading(true)

      const controller = new AbortController()
      abortControllerRef.current = controller

      try {
        const result = await sendChatQuery(
          {
            query,
            useRag: ragDocs.length > 0 ? useRag : false,
            bypassCache: Boolean(options.bypassCache),
            conversationId: isExistingPersisted ? existingId : undefined,
            retryMessageId: options.retryMessageId,
            skipUserAppend: options.skipUserAppend,
          },
          controller.signal
        )

        setBackendStatus('online')
        if (result.rateLimit) {
          setChatRateLimit(result.rateLimit)
        }
        const serverConv = result.conversation
        const assistantMsg = result.message || {
          id: createId(),
          role: 'assistant',
          content: result.content,
          cached: Boolean(result.cached),
          createdAt: new Date().toISOString(),
        }
        const savedUserMsg = result.userMessage

        setConversations((prev) => {
          const updated = prev.map((c) => {
            if (c.id !== tempConvId && c.id !== serverConv?.id) return c
            let nextMessages = [...(c.messages || [])]
            if (savedUserMsg) {
              nextMessages = nextMessages.map((m) =>
                m.id === tempUserMsgId ? savedUserMsg : m
              )
            }
            nextMessages.push(assistantMsg)
            return {
              ...c,
              ...(serverConv || {}),
              id: serverConv?.id || c.id,
              messages: nextMessages,
              messagesLoaded: true,
            }
          })
          return updated.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        })

        if (serverConv?.id && activeId !== serverConv.id) {
          setActiveId(serverConv.id)
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== tempConvId && c.id !== existingId) return c
              return {
                ...c,
                messages: [
                  ...(c.messages || []),
                  {
                    id: createId(),
                    role: 'error',
                    content: 'Request cancelled.',
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            })
          )
        } else {
          if (error.rateLimit) {
            setChatRateLimit(error.rateLimit)
          }
          if (error.isRateLimited) {
            setCooldownSeconds(Math.max(1, error.retryAfter || 30))
          }
          if (
            error.message?.includes('Failed to fetch') ||
            error.message?.includes('502') ||
            error.message?.includes('504')
          ) {
            setBackendStatus('offline')
          }

          const serverConv = error.serverData?.conversation
          const serverErrMsg = error.serverData?.message || {
            id: createId(),
            role: 'error',
            content:
              error.message ||
              'Something went wrong while contacting the backend API.',
            createdAt: new Date().toISOString(),
          }

          setConversations((prev) =>
            prev
              .map((c) => {
                if (c.id !== tempConvId && c.id !== serverConv?.id) return c
                return {
                  ...c,
                  ...(serverConv || {}),
                  id: serverConv?.id || c.id,
                  messages: [...(c.messages || []), serverErrMsg],
                  messagesLoaded: true,
                }
              })
              .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
          )

          if (serverConv?.id) {
            setActiveId(serverConv.id)
          }
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
        setIsLoading(false)
      }
    },
    [activeId, conversations, isLoading, ragDocs.length, useRag]
  )

  const handleStop = () => {
    abortControllerRef.current?.abort()
  }

  const handleRetryForIndex = (msgIndex) => {
    if (!activeConversation || isLoading) return
    let userQuery = ''
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'user') {
        userQuery = activeConversation.messages[i].content
        break
      }
    }
    if (!userQuery) return

    const targetId = activeConversation.messages[msgIndex].id
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== activeConversation.id) return c
        return {
          ...c,
          messages: c.messages.filter((m) => m.id !== targetId),
        }
      })
    )

    sendQuery(userQuery, {
      conversationId: activeConversation.id,
      retryMessageId: targetId,
      skipUserAppend: true,
      bypassCache: true,
    })
  }

  let latestAssistantIdx = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      latestAssistantIdx = i
      break
    }
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  const isCurrentChatLoading = Boolean(activeId && loadingChatId === activeId)

  return (
    <MotionConfig reducedMotion="user">
      {isBootstrapping ? (
        <div className="ambient-glow flex h-dvh w-full flex-col items-center justify-center gap-4 bg-[var(--bg-app)] text-[var(--text-primary)]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-sm dark:text-[#071312]">
            <Sparkles className="h-5.5 w-5.5" />
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
            <span>Restoring secure session…</span>
          </div>
        </div>
      ) : !isAuthenticated ? (
        <AuthScreen
          theme={theme}
          onToggleTheme={toggleTheme}
          backendStatus={backendStatus}
          onCheckHealth={verifyHealth}
        />
      ) : (
        <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
          <Sidebar
            isOpen={sidebarOpen}
            onCloseMobile={() => setSidebarOpen(false)}
            conversations={conversations}
            activeId={activeId}
            onSelectConversation={handleSelectConversation}
            onNewChat={handleNewChat}
            onDeleteConversation={handleDeleteConversation}
            onClearAll={handleClearAll}
            user={user}
            onOpenSessions={() => {
              closeSidebarOnMobile()
              setSessionsModalOpen(true)
            }}
            onLogout={handleLogout}
            ragDocCount={ragDocs.length}
            onOpenKnowledge={() => {
              closeSidebarOnMobile()
              setKnowledgeModalOpen(true)
            }}
          />

          <main className="relative flex min-w-0 flex-1 flex-col">
            <Header
              title={activeConversation?.title}
              sidebarOpen={sidebarOpen}
              onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
              onNewChat={handleNewChat}
              backendStatus={backendStatus}
              redisStatus={redisStatus}
              onCheckHealth={verifyHealth}
              theme={theme}
              onToggleTheme={toggleTheme}
            />

            {/* Scrollable Chat Viewport */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="custom-scrollbar relative flex-1 overflow-y-auto"
            >
              {isCurrentChatLoading ? (
                <div className="flex h-full items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
                  <span>Loading conversation…</span>
                </div>
              ) : messages.length === 0 && !isLoading ? (
                <WelcomeScreen
                  onSelectPrompt={(prompt) => sendQuery(prompt)}
                  backendOk={
                    backendStatus === 'checking' ? null : backendStatus === 'online'
                  }
                />
              ) : (
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
                  <AnimatePresence initial={false}>
                    {messages.map((msg, idx) => (
                      <MessageBubble
                        key={msg.id}
                        message={msg}
                        isLatestAssistant={idx === latestAssistantIdx}
                        onRetry={
                          msg.role !== 'user'
                            ? () => handleRetryForIndex(idx)
                            : undefined
                        }
                      />
                    ))}

                    {isLoading && <ThinkingIndicator key="thinking-indicator" />}
                  </AnimatePresence>

                  <div ref={bottomAnchorRef} className="h-2" />
                </div>
              )}
            </div>

            {/* Floating jump-to-bottom button */}
            <AnimatePresence>
              {showScrollBottom && messages.length > 0 && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 10, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.9 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => scrollToBottom('smooth')}
                  className="absolute bottom-28 right-6 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-md transition-colors hover:bg-[var(--bg-surface-hover)] sm:right-10"
                  title="Jump to latest"
                  aria-label="Jump to latest message"
                >
                  <ArrowDown className="h-4 w-4" />
                </motion.button>
              )}
            </AnimatePresence>

            {/* Bottom Message Composer */}
            <ChatInput
              value={input}
              onChange={setInput}
              onSubmit={() => sendQuery(input)}
              onStop={handleStop}
              isLoading={isLoading}
              ragDocCount={ragDocs.length}
              useRag={useRag}
              onToggleRag={() => setUseRag((prev) => !prev)}
              onOpenKnowledge={() => setKnowledgeModalOpen(true)}
              rateLimit={chatRateLimit}
              cooldownSeconds={cooldownSeconds}
            />
          </main>

          <SessionsModal
            isOpen={sessionsModalOpen}
            onClose={() => setSessionsModalOpen(false)}
            onLogoutAll={handleLogoutAll}
            onCurrentRevoked={forceSignOut}
          />

          <KnowledgeModal
            isOpen={knowledgeModalOpen}
            onClose={() => setKnowledgeModalOpen(false)}
            documents={ragDocs}
            totalChunks={ragTotalChunks}
            embeddingModel={ragEmbeddingModel}
            isLoadingDocs={isLoadingRagDocs}
            onRefreshDocs={refreshRagDocs}
          />
        </div>
      )}
    </MotionConfig>
  )
}
