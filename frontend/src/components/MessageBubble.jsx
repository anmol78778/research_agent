import { useState } from 'react'
import { motion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  AlertCircle,
  ExternalLink,
  Database,
  ChevronDown,
  ChevronUp,
  Zap,
} from 'lucide-react'
import { formatClockTime } from '../utils/storage'

function CodeBlock({ className, children }) {
  const [copied, setCopied] = useState(false)
  const match = /language-(\w+)/.exec(className || '')
  const codeString = String(children).replace(/\n$/, '')

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeString)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0f1318] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-2 text-[11px] font-medium text-slate-400">
        <span className="font-mono uppercase tracking-wider">
          {match ? match[1] : 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-teal-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="custom-scrollbar overflow-x-auto p-3.5">
        <code className="font-mono text-[13px] leading-relaxed">
          {codeString}
        </code>
      </div>
    </div>
  )
}

export default function MessageBubble({ message, onRetry, isLatestAssistant }) {
  const [copied, setCopied] = useState(false)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const isUser = message.role === 'user'
  const isError = message.role === 'error'
  const sources = Array.isArray(message.sources) ? message.sources : []

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-end"
      >
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[var(--bg-user-bubble)] px-4 py-2.5 text-[15px] leading-relaxed text-[var(--text-user-bubble)] shadow-sm sm:max-w-[76%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
        <span className="mt-1.5 pr-1 text-[11px] text-[var(--text-muted)]">
          {formatClockTime(message.createdAt)}
        </span>
      </motion.div>
    )
  }

  if (isError) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex items-start gap-3.5"
      >
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500">
          <AlertCircle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3">
          <p className="text-sm font-medium text-rose-600 dark:text-rose-300">
            Could not complete this request
          </p>
          <p className="mt-1 text-xs leading-relaxed text-rose-600/85 dark:text-rose-200/80">
            {message.content}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try again
            </button>
          )}
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="group flex items-start gap-3.5"
    >
      {/* Assistant Avatar */}
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
        <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
      </div>

      {/* Assistant Body */}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-xs font-semibold tracking-tight text-[var(--text-primary)]">
            Research Agent
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">
            {formatClockTime(message.createdAt)}
          </span>
          {message.cached && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-text)]"
              title="Served instantly from cache"
            >
              <Zap className="h-2.5 w-2.5" />
              Cached
            </span>
          )}
        </div>

        <div className="agent-prose overflow-x-auto">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              pre: ({ children }) => {
                const codeEl = Array.isArray(children) ? children[0] : children
                if (codeEl && typeof codeEl === 'object' && codeEl.props) {
                  return (
                    <CodeBlock className={codeEl.props.className}>
                      {codeEl.props.children}
                    </CodeBlock>
                  )
                }
                return <pre>{children}</pre>
              },
              a: ({ href, children, ...props }) => (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-baseline gap-0.5"
                  {...props}
                >
                  <span>{children}</span>
                  <ExternalLink className="inline h-3 w-3 shrink-0 translate-y-[1px] opacity-70" />
                </a>
              ),
              table: ({ children, ...props }) => (
                <div className="custom-scrollbar my-3 overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                  <table className="!my-0" {...props}>
                    {children}
                  </table>
                </div>
              ),
            }}
          >
            {message.content}
          </ReactMarkdown>
        </div>

        {/* Retrieved RAG Knowledge Sources */}
        {sources.length > 0 && (
          <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70">
            <button
              type="button"
              onClick={() => setSourcesOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>
                  {sources.length} Knowledge Base source{sources.length === 1 ? '' : 's'} used
                </span>
              </span>
              {sourcesOpen ? (
                <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              )}
            </button>

            {sourcesOpen && (
              <div className="space-y-2 border-t border-[var(--border-subtle)] p-2.5">
                {sources.map((src, i) => (
                  <div
                    key={`${src.documentId || src.title}-${i}`}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                        [Source {i + 1}] {src.title}
                      </span>
                      {typeof src.score === 'number' && src.score > 0 && (
                        <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                          {Math.round(src.score * 100)}% match
                        </span>
                      )}
                    </div>
                    {src.snippet && (
                      <p className="line-clamp-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {src.snippet}
                      </p>
                    )}
                    {src.sourceUrl && (
                      <a
                        href={src.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-text)] hover:underline"
                      >
                        <span>Open source URL</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Bar */}
        <div
          className={`mt-2.5 flex items-center gap-1 transition-opacity ${
            isLatestAssistant ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={handleCopyMessage}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            title="Copy response"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span className="text-[var(--accent-text)]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              title="Regenerate response"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}
