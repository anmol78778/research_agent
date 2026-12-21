export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

let accessToken = null
let onAuthExpired = null
let refreshPromise = null

export function setAccessToken(token) {
  accessToken = token || null
}

export function getAccessToken() {
  return accessToken
}

export function clearAccessToken() {
  accessToken = null
}

export function setAuthExpiredHandler(handler) {
  onAuthExpired = typeof handler === 'function' ? handler : null
}

async function parseErrorResponse(res, fallback) {
  const retryAfterHeader = Number(res.headers.get('retry-after'))
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    const data = await res.json().catch(() => null)
    if (data?.error) {
      return {
        message: data.error,
        code: data.code,
        retryAfter: Number(data.retryAfter) || (Number.isFinite(retryAfterHeader) ? retryAfterHeader : 0),
        isRateLimited: res.status === 429,
      }
    }
    if (data?.message) {
      return {
        message: data.message,
        code: data.code,
        retryAfter: Number.isFinite(retryAfterHeader) ? retryAfterHeader : 0,
        isRateLimited: res.status === 429,
      }
    }
  }
  const text = await res.text().catch(() => '')
  if (text) {
    return {
      message: text.length > 220 ? `${text.slice(0, 220)}...` : text,
      retryAfter: Number.isFinite(retryAfterHeader) ? retryAfterHeader : 0,
      isRateLimited: res.status === 429,
    }
  }
  return {
    message: fallback,
    retryAfter: Number.isFinite(retryAfterHeader) ? retryAfterHeader : 0,
    isRateLimited: res.status === 429,
  }
}

/**
 * Single-flight refresh call using the HttpOnly refresh cookie.
 * Concurrent 401s share the same in-flight promise so refresh token rotation
 * never races against itself.
 */
export async function refreshSession() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!res.ok) {
        clearAccessToken()
        return null
      }

      const data = await res.json().catch(() => null)
      if (!data?.accessToken || !data?.user) {
        clearAccessToken()
        return null
      }

      setAccessToken(data.accessToken)
      return data
    } catch {
      return null
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

/**
 * Authenticated fetch wrapper:
 * - Always sends HttpOnly cookies (`credentials: 'include'`)
 * - Attaches `Authorization: Bearer <accessToken>` when present
 * - Automatically refreshes the JWT once on 401 and retries the original request
 */
export async function apiFetch(path, options = {}, { retryOn401 = true } = {}) {
  const headers = new Headers(options.headers || {})
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshSession()
    if (refreshed?.accessToken) {
      const retryHeaders = new Headers(options.headers || {})
      retryHeaders.set('Authorization', `Bearer ${refreshed.accessToken}`)
      if (options.body && !(options.body instanceof FormData) && !retryHeaders.has('Content-Type')) {
        retryHeaders.set('Content-Type', 'application/json')
      }
      return fetch(`${API_BASE}${path}`, {
        ...options,
        headers: retryHeaders,
        credentials: 'include',
      })
    }
    onAuthExpired?.()
  }

  return res
}

export async function registerUser({ name, email, password }) {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  })

  if (!res.ok) {
    const err = await parseErrorResponse(res, 'Could not create your account.')
    throw new Error(err.message)
  }

  const data = await res.json()
  setAccessToken(data.accessToken)
  return data
}

export async function loginUser({ email, password }) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    const err = await parseErrorResponse(res, 'Invalid email or password.')
    throw new Error(err.message)
  }

  const data = await res.json()
  setAccessToken(data.accessToken)
  return data
}

export async function logoutUser() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    })
  } finally {
    clearAccessToken()
  }
}

export async function logoutAllSessions() {
  const res = await apiFetch('/auth/logout-all', { method: 'POST' })
  clearAccessToken()
  if (!res.ok && res.status !== 401) {
    const err = await parseErrorResponse(res, 'Unable to sign out all devices.')
    throw new Error(err.message)
  }
  return res.json().catch(() => ({ message: 'Signed out from all devices.' }))
}

export async function fetchActiveSessions() {
  const res = await apiFetch('/auth/sessions', { method: 'GET' })
  if (!res.ok) {
    const err = await parseErrorResponse(res, 'Unable to load active sessions.')
    throw new Error(err.message)
  }
  const data = await res.json()
  return Array.isArray(data?.sessions) ? data.sessions : []
}

export async function revokeUserSession(sessionId) {
  const res = await apiFetch(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  })
  if (!res.ok) {
    const err = await parseErrorResponse(res, 'Unable to revoke session.')
    throw new Error(err.message)
  }
  return res.json()
}
