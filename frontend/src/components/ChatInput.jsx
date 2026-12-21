import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { ArrowUp, Square, CornerDownLeft, Database, Plus, Clock } from 'lucide-react'

export default function ChatInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isLoading,
  disabled,
  ragDocCount = 0,
  useRag = true,
  onToggleRag,
  onOpenKnowledge,
  rateLimit = null,
  cooldownSeconds = 0,
}) {
  const textareaRef = useRef(null)

  // Auto-grow textarea up to 180px
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, 180)
    el.style.height = `${nextHeight}px`
  }, [value])

  // Focus composer on mount when idle
  useEffect(() => {
    if (!isLoading) {
      textareaRef.current?.focus()
    }
  }, [isLoading])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (!isLoading && cooldownSeconds <= 0 && value.trim()) {
        onSubmit()
      }
    }
  }

  const isCoolingDown = cooldownSeconds > 0
  const canSend = value.trim().length > 0 && !disabled && !isCoolingDown

  return (
    <div className="shrink-0 bg-gradient-to-t from-[var(--bg-app)] via-[var(--bg-app)] to-transparent px-4 pb-4 pt-3 sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-3xl">
        {isCoolingDown && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-300">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Rate limit reached — you can send another query in{' '}
              <strong className="font-semibold tabular-nums">{cooldownSeconds}s</strong>.
            </span>
          </div>
        )}

        <div
          className={`relative flex items-end gap-2 rounded-2xl border bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-sm transition-all duration-150 focus-within:border-[var(--accent)]/60 focus-within:ring-2 focus-within:ring-[var(--accent)]/15 ${
            isLoading ? 'border-[var(--accent)]/35' : 'border-[var(--border-strong)]'
          }`}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading || disabled || isCoolingDown}
            placeholder="Ask a research question or paste a topic to investigate…"
            className="custom-scrollbar max-h-[180px] min-h-[26px] flex-1 resize-none bg-transparent py-1 text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
          />

          {isLoading ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onStop}
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--text-primary)] text-[var(--bg-app)] transition-opacity hover:opacity-85"
              title="Stop waiting for response"
              aria-label="Stop waiting"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={canSend ? { scale: 0.92 } : undefined}
              onClick={onSubmit}
              disabled={!canSend}
              className={`mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all ${
                canSend
                  ? 'bg-[var(--accent)] text-white shadow-xs hover:brightness-110 dark:text-[#081211]'
                  : 'cursor-not-allowed bg-[var(--bg-surface-hover)] text-[var(--text-muted)]'
              }`}
              title="Send message"
              aria-label="Send message"
            >
              <ArrowUp className="h-4.5 w-4.5 stroke-[2.25]" />
            </motion.button>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-[var(--text-muted)]">
          <div className="flex min-w-0 items-center gap-2">
            {onOpenKnowledge && (
              <button
                type="button"
                onClick={onOpenKnowledge}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                title="Manage Knowledge Base documents"
              >
                <Plus className="h-3 w-3 text-[var(--accent-text)]" />
                <span>Add source</span>
              </button>
            )}

            {ragDocCount > 0 && onToggleRag ? (
              <button
                type="button"
                onClick={onToggleRag}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  useRag
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
                title="Toggle Knowledge Base (RAG) grounding for this query"
              >
                <Database className="h-3 w-3" />
                <span>RAG {useRag ? 'ON' : 'OFF'}</span>
                <span className="opacity-70">({ragDocCount})</span>
              </button>
            ) : (
              <span className="truncate">
                Gemini 2.5 Flash + LangGraph + Web Search
              </span>
            )}
            {rateLimit && (
              <span
                className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums sm:inline-flex ${
                  rateLimit.remaining <= 3
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                }`}
                title={`Chat rate limit (${rateLimit.store || 'cache'}): ${rateLimit.remaining} of ${rateLimit.limit} requests left in this window`}
              >
                {rateLimit.remaining}/{rateLimit.limit} left
              </span>
            )}
          </div>

          <span className="hidden shrink-0 items-center gap-1 sm:inline-flex">
            <kbd className="inline-flex items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
              <CornerDownLeft className="h-2.5 w-2.5" /> Enter
            </kbd>
            <span>send</span>
            <span className="mx-1 opacity-40">•</span>
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
              Shift + Enter
            </kbd>
            <span>new line</span>
          </span>
        </div>
      </div>
    </div>
  )
}
