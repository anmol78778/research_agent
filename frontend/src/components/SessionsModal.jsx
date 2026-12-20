import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  ShieldCheck,
  Monitor,
  Smartphone,
  Trash2,
  LogOut,
  Loader2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react'
import { fetchActiveSessions, revokeUserSession } from '../api/authApi'
import { formatRelativeTime } from '../utils/storage'

function parseDeviceLabel(ua = '') {
  const isMobile = /mobile|android|iphone|ipad/i.test(ua)
  let browser = 'Unknown browser'
  if (/edg/i.test(ua)) browser = 'Edge'
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome'
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox'
  else if (/safari/i.test(ua)) browser = 'Safari'
  else if (/curl/i.test(ua)) browser = 'cURL'

  let os = ''
  if (/windows/i.test(ua)) os = 'Windows'
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS'
  else if (/android/i.test(ua)) os = 'Android'
  else if (/iphone|ipad|ios/i.test(ua)) os = 'iOS'
  else if (/linux/i.test(ua)) os = 'Linux'

  return {
    isMobile,
    label: os ? `${browser} on ${os}` : browser,
  }
}

export default function SessionsModal({ isOpen, onClose, onLogoutAll, onCurrentRevoked }) {
  const [sessions, setSessions] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [revokingId, setRevokingId] = useState(null)
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false)
  const [error, setError] = useState('')

  const loadSessions = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const list = await fetchActiveSessions()
      setSessions(list)
    } catch (err) {
      setError(err.message || 'Unable to load active sessions.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      loadSessions()
    }
  }, [isOpen, loadSessions])

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  const handleRevoke = async (sessionId) => {
    setRevokingId(sessionId)
    setError('')
    try {
      const res = await revokeUserSession(sessionId)
      if (res?.revokedCurrent) {
        onClose()
        onCurrentRevoked?.()
        return
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId))
    } catch (err) {
      setError(err.message || 'Unable to revoke session.')
    } finally {
      setRevokingId(null)
    }
  }

  const handleLogoutAll = async () => {
    setIsLoggingOutAll(true)
    setError('')
    try {
      onClose()
      await onLogoutAll()
    } catch (err) {
      setError(err.message || 'Unable to sign out all devices.')
      setIsLoggingOutAll(false)
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sessions-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 id="sessions-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
                    Active JWT Sessions
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Devices currently authorized for your account
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={loadSessions}
                  disabled={isLoading}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                  title="Refresh sessions"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="custom-scrollbar max-h-[360px] overflow-y-auto px-5 py-4">
              {error && (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {isLoading && sessions.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
                  Loading sessions…
                </div>
              ) : sessions.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                  No active sessions found.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {sessions.map((session) => {
                    const { isMobile, label } = parseDeviceLabel(session.userAgent)
                    const DeviceIcon = isMobile ? Smartphone : Monitor
                    return (
                      <li
                        key={session.id}
                        className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/70 p-3"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                          <DeviceIcon className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {label}
                            </p>
                            {session.isCurrent && (
                              <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            Active {formatRelativeTime(session.lastUsedAt)} · Signed in{' '}
                            {formatRelativeTime(session.createdAt)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRevoke(session.id)}
                          disabled={revokingId === session.id}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-50"
                          title={session.isCurrent ? 'Sign out this session' : 'Revoke session'}
                        >
                          {revokingId === session.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>{session.isCurrent ? 'Sign out' : 'Revoke'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-app)]/50 px-5 py-3">
              <button
                type="button"
                onClick={handleLogoutAll}
                disabled={isLoggingOutAll || sessions.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-50"
              >
                {isLoggingOutAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                <span>Sign out all devices</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                Done
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
