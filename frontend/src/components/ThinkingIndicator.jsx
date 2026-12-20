import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Globe, FileText, Sparkles } from 'lucide-react'

const STAGES = [
  { icon: Sparkles, label: 'Analyzing your question…' },
  { icon: Globe, label: 'Searching the web for fresh sources…' },
  { icon: FileText, label: 'Reading pages & synthesizing findings…' },
]

export default function ThinkingIndicator() {
  const [stageIndex, setStageIndex] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => {
      setStageIndex((prev) => (prev < STAGES.length - 1 ? prev + 1 : prev))
    }, 3200)
    return () => clearInterval(timer)
  }, [])

  const current = STAGES[stageIndex]
  const StageIcon = current.icon

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="flex items-start gap-3.5 py-2"
    >
      {/* Animated Research Orb */}
      <div className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <motion.div
          className="absolute inset-0 rounded-xl bg-[var(--accent)]/15"
          animate={{ scale: [1, 1.18, 1], opacity: [0.35, 0.7, 0.35] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <StageIcon className="relative h-4 w-4 text-[var(--accent-text)]" />
      </div>

      {/* Stage Status & Skeleton */}
      <div className="min-w-0 flex-1 space-y-2.5 pt-1">
        <div className="flex items-center gap-2.5">
          <AnimatePresence mode="wait">
            <motion.span
              key={stageIndex}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="shimmer-text text-sm font-medium"
            >
              {current.label}
            </motion.span>
          </AnimatePresence>

          <span className="inline-flex items-center gap-1">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                animate={{ opacity: [0.25, 1, 0.25], y: [0, -2, 0] }}
                transition={{
                  duration: 1.1,
                  repeat: Infinity,
                  delay: dot * 0.16,
                  ease: 'easeInOut',
                }}
              />
            ))}
          </span>
        </div>

        {/* Subtle content placeholders */}
        <div className="space-y-2 pt-0.5">
          <motion.div
            className="h-2.5 w-11/12 max-w-md rounded-full bg-[var(--bg-surface-hover)]"
            animate={{ opacity: [0.45, 0.85, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="h-2.5 w-8/12 max-w-xs rounded-full bg-[var(--bg-surface-hover)]"
            animate={{ opacity: [0.45, 0.85, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, delay: 0.25, ease: 'easeInOut' }}
          />
        </div>
      </div>
    </motion.div>
  )
}
