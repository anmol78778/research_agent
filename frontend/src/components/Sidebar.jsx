import { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles,
  Plus,
  MessageSquare,
  Trash2,
  Search,
  Globe,
  FileSearch,
  X,
  ShieldCheck,
  LogOut,
  Database,
} from 'lucide-react'
import { formatRelativeTime, getInitials } from '../utils/storage'

export default function Sidebar({
  isOpen,
  onCloseMobile,
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onClearAll,
  user,
  onOpenSessions,
  onLogout,
  ragDocCount = 0,
  onOpenKnowledge,
}) {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((conv) => {
      if (conv.title.toLowerCase().includes(q)) return true
      if (conv.lastMessagePreview?.toLowerCase().includes(q)) return true
      if (Array.isArray(conv.messages)) {
        return conv.messages.some((m) => m.content?.toLowerCase().includes(q))
      }
      return false
    })
  }, [conversations, searchQuery])

  const sidebarContent = (
    <div className="flex h-full w-72 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
      {/* Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-xs dark:text-[#071312]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Research Agent
            </p>
            {/* <p className="text-[11px] text-[var(--text-muted)]">Gemini 2.5 Flash</p> */}
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-7.5 w-7.5 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat CTA & Knowledge Base shortcut */}
      <div className="space-y-2 px-3 pb-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onNewChat}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)] shadow-xs transition-colors hover:bg-[var(--bg-surface-hover)]"
        >
          <Plus className="h-4 w-4 text-[var(--accent-text)]" />
          <span>New research</span>
        </motion.button>

        <button
          type="button"
          onClick={onOpenKnowledge}
          className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-2">
            <Database className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>Knowledge Base</span>
          </span>
          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
            {ragDocCount}
          </span>
        </button>
      </div>

      {/* Search History */}
      {conversations.length > 0 && (
        <div className="px-3 pb-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/50 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Conversation List */}
      <div className="custom-scrollbar flex-1 overflow-y-auto px-2.5 py-1">
        <div className="mb-1.5 flex items-center justify-between px-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Recent
          </span>
          {conversations.length > 1 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-[11px] text-[var(--text-muted)] transition-colors hover:text-rose-500"
            >
              Clear all
            </button>
          )}
        </div>

        {filteredConversations.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
            {conversations.length === 0
              ? 'Your research threads will appear here.'
              : 'No matching conversations.'}
          </div>
        ) : (
          <ul className="space-y-0.5">
            {filteredConversations.map((conv) => {
              const isActive = conv.id === activeId
              return (
                <li key={conv.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectConversation(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectConversation(conv.id)
                      }
                    }}
                    className={`group flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <MessageSquare
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">
                        {conv.title}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {formatRelativeTime(conv.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteConversation(conv.id)
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition-all hover:bg-rose-500/15 hover:text-rose-500 group-hover:opacity-100 focus:opacity-100"
                      title="Delete chat"
                      aria-label="Delete chat"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Connected Agent Tools & User Account Footer */}
      <div className="shrink-0 space-y-3 border-t border-[var(--border-subtle)] p-3">
        <div>
          <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Active Agent Tools
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface)]/70 px-2 py-1.5 text-xs text-[var(--text-secondary)]">
              <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
              <span className="truncate font-mono text-[10px]">web_search</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface)]/70 px-2 py-1.5 text-xs text-[var(--text-secondary)]">
              <FileSearch className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
              <span className="truncate font-mono text-[10px]">fetch_url</span>
            </div>
          </div>
        </div>

        {user && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent-text)]">
                {getInitials(user.name)}
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {user.email}
                </p>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-[var(--border-subtle)] pt-2">
              <button
                type="button"
                onClick={onOpenSessions}
                className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>Sessions</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-rose-500/10 hover:text-rose-500"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 288, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="hidden h-full shrink-0 overflow-hidden lg:block"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile slide-over drawer */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseMobile}
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] lg:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="fixed inset-y-0 left-0 z-50 lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
