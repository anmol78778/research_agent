import {
  PanelLeft,
  SquarePen,
  Sun,
  Moon,
  RefreshCw,
} from 'lucide-react'

export default function Header({
  title,
  sidebarOpen,
  onToggleSidebar,
  onNewChat,
  backendStatus,
  onCheckHealth,
  theme,
  onToggleTheme,
}) {
  const isOnline = backendStatus === 'online'
  const isChecking = backendStatus === 'checking'

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/85 px-3 backdrop-blur-md sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
        >
          <PanelLeft className="h-4.5 w-4.5" />
        </button>

        {!sidebarOpen && (
          <button
            type="button"
            onClick={onNewChat}
            className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            title="New chat"
            aria-label="New chat"
          >
            <SquarePen className="h-4.5 w-4.5" />
          </button>
        )}

        <div className="min-w-0 pl-1">
          <h2 className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            {title || 'Research Agent'}
          </h2>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Backend Health Pill */}
        <button
          type="button"
          onClick={onCheckHealth}
          title="Click to check backend status (port 8000)"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <span className="relative flex h-2 w-2">
            {isOnline && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isChecking
                  ? 'bg-amber-400'
                  : isOnline
                    ? 'bg-emerald-500'
                    : 'bg-rose-500'
              }`}
            />
          </span>
          <span className="hidden sm:inline">
            {isChecking ? 'Checking…' : isOnline ? 'API Ready' : 'API Offline'}
          </span>
          <RefreshCw
            className={`h-3 w-3 text-[var(--text-muted)] ${isChecking ? 'animate-spin' : ''}`}
          />
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
      </div>
    </header>
  )
}
