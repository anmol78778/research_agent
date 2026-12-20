import { motion } from 'framer-motion'
import {
  Globe,
  FileSearch,
  Sparkles,
  ArrowUpRight,
  Cpu,
  TrendingUp,
  BookOpen,
  Code2,
} from 'lucide-react'

const STARTER_PROMPTS = [
  {
    icon: TrendingUp,
    category: 'Latest News',
    title: 'Key breakthroughs in AI agents',
    prompt: 'What are the most important recent breakthroughs in autonomous AI agents?',
  },
  {
    icon: Globe,
    category: 'Web Research',
    title: 'Compare Vite vs Next.js in 2026',
    prompt: 'Compare Vite and Next.js for building modern React applications with pros and cons.',
  },
  {
    icon: BookOpen,
    category: 'Deep Dive',
    title: 'How LangGraph tool loops work',
    prompt: 'Explain how LangGraph StateGraph and conditional edges power tool-calling AI agents.',
  },
  {
    icon: Code2,
    category: 'Technical',
    title: 'React 19 performance features',
    prompt: 'Summarize the key features and performance improvements introduced in React 19.',
  },
]

const CAPABILITIES = [
  { icon: Globe, label: 'Live Web Search (Ateve)' },
  { icon: FileSearch, label: 'URL Extraction' },
  { icon: Cpu, label: 'Gemini 2.5 Flash + LangGraph' },
]

export default function WelcomeScreen({ onSelectPrompt, backendOk }) {
  return (
    <div className="ambient-glow flex min-h-full flex-col items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-2xl">
        {/* Brand Emblem & Heading */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-sm">
            <Sparkles className="h-5.5 w-5.5 text-[var(--accent-text)]" />
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            What would you like to research?
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
            Ask anything—this agent searches the live web, reads full pages, and
            synthesizes clear, structured answers for you.
          </p>

          {/* Capability Pills */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {CAPABILITIES.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-1 text-xs font-medium text-[var(--text-secondary)]"
              >
                <Icon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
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
            Backend server appears offline. Start it from <code className="font-mono font-medium">backend/</code> with{' '}
            <code className="font-mono font-medium">npm run dev</code> (port 8000).
          </motion.div>
        )}

        {/* Starter Prompt Grid */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="mt-9 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {STARTER_PROMPTS.map((item, idx) => {
            const Icon = item.icon
            return (
              <motion.button
                key={item.title}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                transition={{ duration: 0.15 }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => onSelectPrompt(item.prompt)}
                className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                style={{ transitionDelay: `${idx * 10}ms` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    <Icon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    {item.category}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-text)] group-hover:opacity-100" />
                </div>

                <div className="mt-2.5">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {item.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.prompt}
                  </p>
                </div>
              </motion.button>
            )
          })}
        </motion.div>
      </div>
    </div>
  )
}
