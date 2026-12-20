import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Sun,
  Moon,
  AlertCircle,
  ShieldCheck,
  Globe,
  FileSearch,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function AuthScreen({ theme, onToggleTheme, backendStatus, onCheckHealth }) {
  const { login, register } = useAuth()
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isRegister = mode === 'register'
  const isOnline = backendStatus === 'online'
  const isChecking = backendStatus === 'checking'

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const trimmedEmail = email.trim()
    const trimmedName = name.trim()

    if (isRegister && trimmedName.length < 2) {
      setError('Please enter your name (at least 2 characters).')
      return
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < (isRegister ? 8 : 1)) {
      setError(
        isRegister
          ? 'Password must be at least 8 characters long.'
          : 'Please enter your password.'
      )
      return
    }

    setIsSubmitting(true)
    try {
      if (isRegister) {
        await register({ name: trimmedName, email: trimmedEmail, password })
      } else {
        await login({ email: trimmedEmail, password })
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="ambient-glow relative flex min-h-dvh w-full flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Top Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-xs dark:text-[#071312]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Research Agent
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">JWT Session Auth</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCheckHealth}
            title="Check backend status (port 8000)"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isChecking ? 'bg-amber-400' : isOnline ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
            <span className="hidden sm:inline">
              {isChecking ? 'Checking…' : isOnline ? 'API Ready' : 'API Offline'}
            </span>
            <RefreshCw className={`h-3 w-3 text-[var(--text-muted)] ${isChecking ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Editorial Pitch (desktop) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="hidden space-y-6 lg:col-span-6 lg:block"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--accent-text)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Protected with rotating JWT sessions
            </div>

            <h1 className="text-4xl font-semibold leading-[1.14] tracking-tight text-[var(--text-primary)]">
              Your private workspace for deep web research.
            </h1>

            <p className="max-w-md text-[15px] leading-relaxed text-[var(--text-secondary)]">
              Sign in to access Gemini 2.5 Flash powered web search, URL extraction,
              and your personal research history across devices.
            </p>

            <div className="space-y-3 pt-2">
              {[
                {
                  icon: Globe,
                  title: 'Live web search & extraction',
                  desc: 'Searches fresh sources and reads full web pages via Ateve.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Short-lived JWT + HttpOnly refresh',
                  desc: 'Tokens stay in memory and rotate silently with session revocation.',
                },
                {
                  icon: FileSearch,
                  title: 'Isolated conversation history',
                  desc: 'Every account keeps its own research threads separate.',
                },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-text)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Form Card */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto w-full max-w-md lg:col-span-6"
          >
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-xl shadow-black/5 sm:p-7 dark:shadow-black/30">
              {/* Segmented Mode Tabs */}
              <div className="relative mb-6 grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1">
                {['login', 'register'].map((tab) => {
                  const active = mode === tab
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => switchMode(tab)}
                      className={`relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-mode-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-lg bg-[var(--bg-surface)] shadow-xs ring-1 ring-[var(--border-subtle)]"
                        />
                      )}
                      {tab === 'login' ? 'Sign In' : 'Create Account'}
                    </button>
                  )
                })}
              </div>

              <div className="mb-5">
                <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {isRegister ? 'Create your account' : 'Welcome back'}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {isRegister
                    ? 'Start a secure session to chat with the research agent.'
                    : 'Sign in with your email and password to continue.'}
                </p>
              </div>

              {/* Offline warning */}
              {backendStatus === 'offline' && (
                <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-600 dark:text-amber-300">
                  Backend server appears offline. Run <code className="font-mono font-medium">npm run dev</code> inside <code className="font-mono font-medium">backend/</code>.
                </div>
              )}

              {/* Error banner */}
              <AnimatePresence initial={false}>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                    exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit} className="space-y-4">
                <AnimatePresence initial={false}>
                  {isRegister && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                        Full name
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          autoComplete="name"
                          placeholder="Anmol Sharma"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] py-2.5 pl-10 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] py-2.5 pl-10 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      placeholder={isRegister ? 'Minimum 8 characters' : 'Enter your password'}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.985 }}
                  disabled={isSubmitting}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-65 dark:text-[#081211]"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{isRegister ? 'Creating account…' : 'Signing in…'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isRegister ? 'Create account' : 'Sign in'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </motion.button>
              </form>

              <div className="mt-5 border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-muted)]">
                {isRegister ? 'Already have an account?' : 'New to Research Agent?'}{' '}
                <button
                  type="button"
                  onClick={() => switchMode(isRegister ? 'login' : 'register')}
                  className="font-semibold text-[var(--accent-text)] hover:underline"
                >
                  {isRegister ? 'Sign in' : 'Create one'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  )
}
