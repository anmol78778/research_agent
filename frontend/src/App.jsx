import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig, AnimatePresence, motion } from 'framer-motion'
import { ArrowDown } from 'lucide-react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import WelcomeScreen from './components/WelcomeScreen'
import MessageBubble from './components/MessageBubble'
import ThinkingIndicator from './components/ThinkingIndicator'
import ChatInput from './components/ChatInput'
import { checkBackendHealth, sendChatQuery } from './api/chatApi'
import {
  createConversation,
  createId,
  deriveTitleFromQuery,
  loadConversations,
  loadTheme,
  saveConversations,
  saveTheme,
} from './utils/storage'

export default function App() {
  const [theme, setTheme] = useState(() => loadTheme())
  const [conversations, setConversations] = useState(() => loadConversations())
  const [activeId, setActiveId] = useState(() => {
    const saved = loadConversations()
    return saved[0]?.id ?? null
  })
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [backendStatus, setBackendStatus] = useState('checking')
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

  // Persist conversations
  useEffect(() => {
    saveConversations(conversations)
  }, [conversations])

  // Check backend health
  const verifyHealth = useCallback(async () => {
    setBackendStatus('checking')
    const result = await checkBackendHealth()
    setBackendStatus(result.ok ? 'online' : 'offline')
  }, [])

  useEffect(() => {
    verifyHealth()
  }, [verifyHealth])

  // Scroll helper
  const scrollToBottom = useCallback((behavior = 'smooth') => {
    bottomAnchorRef.current?.scrollIntoView({ behavior, block: 'end' })
  }, [])

  useEffect(() => {
    if (messages.length > 0 || isLoading) {
      scrollToBottom('smooth')
    }
  }, [messages.length, isLoading, scrollToBottom])

  // Track scroll position for "Jump to latest" button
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
  }

  const handleDeleteConversation = (id) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null)
      }
      return next
    })
  }

  const handleClearAll = () => {
    if (isLoading) {
      abortControllerRef.current?.abort()
    }
    setConversations([])
    setActiveId(null)
  }

  const appendMessage = useCallback((convId, msg) => {
    setConversations((prev) =>
      prev
        .map((c) => {
          if (c.id !== convId) return c
          return {
            ...c,
            updatedAt: new Date().toISOString(),
            messages: [...c.messages, msg],
          }
        })
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    )
  }, [])

  const sendQuery = useCallback(
    async (rawQuery, options = {}) => {
      const query = rawQuery.trim()
      if (!query || isLoading) return

      let targetConvId = options.conversationId ?? activeId

      if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
        const newConv = createConversation(deriveTitleFromQuery(query))
        const userMessage = {
          id: createId(),
          role: 'user',
          content: query,
          createdAt: new Date().toISOString(),
        }
        newConv.messages = [userMessage]
        setConversations((prev) => [newConv, ...prev])
        setActiveId(newConv.id)
        targetConvId = newConv.id
      } else if (!options.skipUserAppend) {
        const userMessage = {
          id: createId(),
          role: 'user',
          content: query,
          createdAt: new Date().toISOString(),
        }
        setConversations((prev) =>
          prev
            .map((c) => {
              if (c.id !== targetConvId) return c
              const nextTitle =
                c.messages.length === 0 ? deriveTitleFromQuery(query) : c.title
              return {
                ...c,
                title: nextTitle,
                updatedAt: new Date().toISOString(),
                messages: [...c.messages, userMessage],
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
        const reply = await sendChatQuery(query, controller.signal)
        setBackendStatus('online')
        appendMessage(targetConvId, {
          id: createId(),
          role: 'assistant',
          content: reply,
          createdAt: new Date().toISOString(),
        })
      } catch (error) {
        if (error.name === 'AbortError') {
          appendMessage(targetConvId, {
            id: createId(),
            role: 'error',
            content: 'Request cancelled.',
            createdAt: new Date().toISOString(),
          })
        } else {
          if (error.message?.includes('Failed to fetch') || error.message?.includes('502') || error.message?.includes('504')) {
            setBackendStatus('offline')
          }
          appendMessage(targetConvId, {
            id: createId(),
            role: 'error',
            content:
              error.message ||
              'Something went wrong while contacting the backend API.',
            createdAt: new Date().toISOString(),
          })
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
        setIsLoading(false)
      }
    },
    [activeId, appendMessage, conversations, isLoading]
  )

  const handleStop = () => {
    abortControllerRef.current?.abort()
  }

  const handleRetryForIndex = (msgIndex) => {
    if (!activeConversation || isLoading) return
    // Find the nearest preceding user message
    let userQuery = ''
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'user') {
        userQuery = activeConversation.messages[i].content
        break
      }
    }
    if (!userQuery) return

    // Remove the error/assistant message being retried so the thread stays clean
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
      skipUserAppend: true,
    })
  }

  // Find latest assistant message index so its action bar stays visible
  let latestAssistantIdx = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      latestAssistantIdx = i
      break
    }
  }

  return (
    <MotionConfig reducedMotion="user">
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
        />

        <main className="relative flex min-w-0 flex-1 flex-col">
          <Header
            title={activeConversation?.title}
            sidebarOpen={sidebarOpen}
            onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
            onNewChat={handleNewChat}
            backendStatus={backendStatus}
            onCheckHealth={verifyHealth}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          />

          {/* Scrollable Chat Viewport */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="custom-scrollbar relative flex-1 overflow-y-auto"
          >
            {messages.length === 0 && !isLoading ? (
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
          />
        </main>
      </div>
    </MotionConfig>
  )
}
