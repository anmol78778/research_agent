import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Globe,
  FileSearch,
  Sparkles,
  ArrowUpRight,
  Cpu,
  RefreshCw,
  FlaskConical,
  Newspaper,
  Zap,
  AlertCircle,
  ExternalLink,
} from 'lucide-react'
import { fetchTrendingNews } from '../api/trendingApi'
import { formatRelativeTime } from '../utils/storage'

const CATEGORIES = [
  { id: 'all', label: 'All', icon: Sparkles },
  { id: 'ai', label: 'AI', icon: Cpu },
  { id: 'tech', label: 'Tech', icon: Zap },
  { id: 'world', label: 'World', icon: Globe },
  { id: 'research', label: 'Research', icon: FlaskConical },
]

const CAPABILITIES = [
  { icon: Globe, label: 'Live Web Search (Ateve)' },
  { icon: FileSearch, label: 'URL Extraction' },
  { icon: Cpu, label: 'Gemini 2.5 Flash + LangGraph' },
]

function getCategoryMeta(category) {
  switch (category) {
    case 'ai':
      return { icon: Cpu, label: 'AI' }
    case 'tech':
      return { icon: Zap, label: 'Tech' }
    case 'world':
      return { icon: Globe, label: 'World' }
    case 'research':
      return { icon: FlaskConical, label: 'Research' }
    default:
      return { icon: Newspaper, label: 'News' }
  }
}

export default function WelcomeScreen({ onSelectPrompt, backendOk }) {
  const [category, setCategory] = useState('all')
  const [items, setItems] = useState([])
  const [updatedAt, setUpdatedAt] = useState(null)
  const [isCached, setIsCached] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState('')
  const abortRef = useRef(null)

  const loadTrending = useCallback(async (targetCategory, { refresh = false } = {}) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    if (refresh) {
      setIsRefreshing(true)
    } else {
      setIsLoading(true)
    }
    setError('')

    try {
      const data = await fetchTrendingNews(
        { category: targetCategory, refresh },
        controller.signal
      )
      setItems(Array.isArray(data?.items) ? data.items : [])
      setUpdatedAt(data?.updatedAt || null)
      setIsCached(Boolean(data?.cached))
    } catch (err) {
      if (err.name === 'AbortError') return
      setError(err.message || 'Unable to load trending news.')
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (backendOk === false) {
      setIsLoading(false)
      return
    }
    loadTrending(category)
    return () => abortRef.current?.abort()
  }, [category, backendOk, loadTrending])

  return (
    <div className="ambient-glow flex min-h-full flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
      <div className="w-full max-w-3xl">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-sm">
            <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            What would you like to research?
          </h1>
          <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
            Pick a live story below to dive deeper, or ask any question of your own.
          </p>

          {/* Compact capability pills */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {CAPABILITIES.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
              >
                <Icon className="h-3 w-3 text-[var(--accent-text)]" />
                {label}
              </span>
            ))}
          </div>
        </motion.div>

        {/* Backend offline gentle notice */}
        {backendOk === false && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto mt-6 max-w-lg rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-center text-xs text-amber-600 dark:text-amber-300"
          >
            Backend server appears offline. Start it from{' '}
            <code className="font-mono font-medium">backend/</code> with{' '}
            <code className="font-mono font-medium">npm run dev</code> (port 8000).
          </motion.div>
        )}

        {/* Trending News Toolbar */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
            {/* Category Tabs */}
            <div className="custom-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
              {CATEGORIES.map(({ id, label, icon: Icon }) => {
                const active = category === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCategory(id)}
                    className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="trending-category-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xs"
                      />
                    )}
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>

            {/* Live Status + Refresh */}
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              {!isLoading && updatedAt && (
                <span className="hidden items-center gap-1 sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {isCached ? 'Cached' : 'Live'} · {formatRelativeTime(updatedAt)}
                </span>
              )}
              <button
                type="button"
                onClick={() => loadTrending(category, { refresh: true })}
                disabled={isLoading || isRefreshing || backendOk === false}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
                title="Fetch latest trending stories"
              >
                <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-8 text-center">
              <AlertCircle className="h-5 w-5 text-rose-500" />
              <p className="text-xs font-medium text-rose-600 dark:text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => loadTrending(category, { refresh: true })}
                className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Try again
              </button>
            </div>
          )}

          {/* Skeleton Loading Grid */}
          {isLoading && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 w-20 animate-pulse rounded-full bg-[var(--bg-surface-hover)]" />
                    <div className="h-3 w-12 animate-pulse rounded-full bg-[var(--bg-surface-hover)]" />
                  </div>
                  <div className="mt-3 h-4 w-11/12 animate-pulse rounded-full bg-[var(--bg-surface-hover)]" />
                  <div className="mt-2 h-3 w-full animate-pulse rounded-full bg-[var(--bg-surface-hover)]" />
                  <div className="mt-1.5 h-3 w-8/12 animate-pulse rounded-full bg-[var(--bg-surface-hover)]" />
                </div>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !error && items.length === 0 && backendOk !== false && (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] px-6 py-10 text-center text-xs text-[var(--text-muted)]">
              No trending stories found right now. Try refreshing or ask a question below.
            </div>
          )}

          {/* Live Trending Cards */}
          {!isLoading && !error && items.length > 0 && (
            <AnimatePresence mode="wait">
              <motion.div
                key={category}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                {items.map((item, idx) => {
                  const meta = getCategoryMeta(item.category)
                  const Icon = meta.icon
                  return (
                    <motion.div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.03 }}
                      onClick={() => onSelectPrompt(item.prompt)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectPrompt(item.prompt)
                        }
                      }}
                      className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                          <span>{item.categoryLabel || meta.label}</span>
                          <span className="opacity-40">·</span>
                          <span className="truncate font-medium normal-case tracking-normal">
                            {item.source}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition-all hover:bg-[var(--bg-app)] hover:text-[var(--accent-text)] group-hover:opacity-100 focus:opacity-100"
                            title="Open original article"
                            aria-label="Open original article"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-text)] group-hover:opacity-100" />
                        </div>
                      </div>

                      <div className="mt-2">
                        <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        {item.snippet && (
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {item.snippet}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>
                          {item.publishedAt ? formatRelativeTime(item.publishedAt) : 'Trending'}
                        </span>
                        <span className="font-medium text-[var(--accent-text)] opacity-0 transition-opacity group-hover:opacity-100">
                          Research with AI →
                        </span>
                      </div>
                    </motion.div>
                  )
                })}
              </motion.div>
            </AnimatePresence>
          )}
        </motion.div>
      </div>
    </div>
  )
}
