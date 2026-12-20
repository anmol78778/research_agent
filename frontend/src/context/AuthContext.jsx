import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  clearAccessToken,
  loginUser,
  logoutAllSessions,
  logoutUser,
  refreshSession,
  registerUser,
  setAuthExpiredHandler,
} from '../api/authApi'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [currentSessionId, setCurrentSessionId] = useState(null)
  const [isBootstrapping, setIsBootstrapping] = useState(true)

  const handleForcedSignOut = useCallback(() => {
    clearAccessToken()
    setUser(null)
    setCurrentSessionId(null)
  }, [])

  useEffect(() => {
    setAuthExpiredHandler(handleForcedSignOut)
    return () => setAuthExpiredHandler(null)
  }, [handleForcedSignOut])

  // Silently restore JWT session on app boot using HttpOnly refresh cookie
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const data = await refreshSession()
        if (!active) return
        if (data?.user) {
          setUser(data.user)
          setCurrentSessionId(data.session?.id ?? null)
        } else {
          setUser(null)
          setCurrentSessionId(null)
        }
      } finally {
        if (active) setIsBootstrapping(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const data = await loginUser({ email, password })
    setUser(data.user)
    setCurrentSessionId(data.session?.id ?? null)
    return data.user
  }, [])

  const register = useCallback(async ({ name, email, password }) => {
    const data = await registerUser({ name, email, password })
    setUser(data.user)
    setCurrentSessionId(data.session?.id ?? null)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutUser()
    } finally {
      setUser(null)
      setCurrentSessionId(null)
    }
  }, [])

  const logoutAll = useCallback(async () => {
    try {
      await logoutAllSessions()
    } finally {
      setUser(null)
      setCurrentSessionId(null)
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      currentSessionId,
      isAuthenticated: Boolean(user),
      isBootstrapping,
      login,
      register,
      logout,
      logoutAll,
      forceSignOut: handleForcedSignOut,
    }),
    [
      user,
      currentSessionId,
      isBootstrapping,
      login,
      register,
      logout,
      logoutAll,
      handleForcedSignOut,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider')
  }
  return ctx
}
