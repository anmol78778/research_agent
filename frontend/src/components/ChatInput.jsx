import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { ArrowUp, Square, CornerDownLeft } from 'lucide-react'

export default function ChatInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isLoading,
  disabled,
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
      if (!isLoading && value.trim()) {
        onSubmit()
      }
    }
  }

  const canSend = value.trim().length > 0 && !disabled

  return (
    <div className="shrink-0 bg-gradient-to-t from-[var(--bg-app)] via-[var(--bg-app)] to-transparent px-4 pb-4 pt-3 sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-3xl">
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
            disabled={isLoading || disabled}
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
          <span className="truncate">
            Each query runs independently via LangGraph + Gemini 2.5 Flash.
          </span>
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
