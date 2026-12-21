import { API_BASE, apiFetch } from './authApi'

/**
 * Normalizes LangChain/Gemini message content.
 */
export function normalizeAgentContent(payload) {
  if (typeof payload === 'string') {
    return payload.trim()
  }

  if (Array.isArray(payload)) {
    const joined = payload
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object') {
          if (typeof part.text === 'string') return part.text
          if (typeof part.content === 'string') return part.content
        }
        return ''
      })
      .filter(Boolean)
      .join('\n\n')
      .trim()

    return joined || 'Received an empty response from the research agent.'
  }

  if (payload && typeof payload === 'object') {
    if (typeof payload.text === 'string') return payload.text.trim()
    if (typeof payload.content === 'string') return payload.content.trim()
    if (typeof payload.response === 'string') return payload.response.trim()
    if (typeof payload.message === 'string') return payload.message.trim()
    return '```json\n' + JSON.stringify(payload, null, 2) + '\n```'
  }

  return String(payload ?? '').trim() || 'Received an empty response from the research agent.'
}

async function parseError(res, fallback) {
  const contentType = res.headers.get('content-type') || ''
  try {
    if (contentType.includes('application/json')) {
      const data = await res.json()
      return {
        message: data?.error || data?.message || fallback,
        data,
      }
    }
    const text = await res.text()
    return {
      message: text ? (text.length > 240 ? `${text.slice(0, 240)}...` : text) : fallback,
      data: null,
    }
  } catch {
    return { message: fallback, data: null }
  }
}

function extractRateLimitHeaders(res) {
  const limit = Number(res.headers.get('x-ratelimit-limit'))
  const remaining = Number(res.headers.get('x-ratelimit-remaining'))
  const reset = Number(res.headers.get('x-ratelimit-reset'))
  const retryAfter = Number(res.headers.get('retry-after'))
  const store = res.headers.get('x-ratelimit-store') || null

  if (!Number.isFinite(limit) || limit <= 0) return null
  return {
    limit,
    remaining: Number.isFinite(remaining) ? remaining : 0,
    reset: Number.isFinite(reset) ? reset : 0,
    retryAfter: Number.isFinite(retryAfter) ? retryAfter : 0,
    store,
  }
}

/**
 * Checks public GET / on the backend (returns { message: "healthy", database, redis, cacheStore }).
 */
export async function checkBackendHealth(signal) {
  try {
    const res = await fetch(`${API_BASE}/`, {
      method: 'GET',
      signal,
    })

    if (!res.ok) {
      return { ok: false, status: res.status }
    }

    const data = await res.json().catch(() => null)
    return {
      ok: true,
      message: data?.message || 'healthy',
      database: data?.database || 'unknown',
      redis: data?.redis || 'memory-fallback',
      cacheStore: data?.cacheStore || 'memory-fallback',
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error
    }
    return {
      ok: false,
      error: error.message,
    }
  }
}

/**
 * DELETE /cache/clear - clears current user's cached chats, RAG searches & AI replies.
 */
export async function clearUserCache() {
  const res = await apiFetch('/cache/clear', { method: 'DELETE' })
  if (!res.ok) {
    const err = await parseError(res, 'Unable to clear cache.')
    throw new Error(err.message)
  }
  return res.json()
}

/**
 * GET /chats - fetches all conversation summaries from MongoDB for the active user.
 */
export async function fetchConversations(signal) {
  const res = await apiFetch('/chats', { method: 'GET', signal })
  if (!res.ok) {
    const err = await parseError(res, 'Unable to load your saved chats.')
    throw new Error(err.message)
  }
  const data = await res.json()
  return Array.isArray(data?.conversations) ? data.conversations : []
}

/**
 * GET /chats/:chatId - fetches a single conversation with all messages from MongoDB.
 */
export async function fetchConversationById(chatId, signal) {
  const res = await apiFetch(`/chats/${encodeURIComponent(chatId)}`, {
    method: 'GET',
    signal,
  })
  if (!res.ok) {
    const err = await parseError(res, 'Unable to load conversation messages.')
    throw new Error(err.message)
  }
  const data = await res.json()
  return data?.conversation ?? null
}

/**
 * DELETE /chats/:chatId - deletes one conversation from MongoDB.
 */
export async function deleteConversationById(chatId) {
  const res = await apiFetch(`/chats/${encodeURIComponent(chatId)}`, {
    method: 'DELETE',
  })
  if (!res.ok) {
    const err = await parseError(res, 'Unable to delete conversation.')
    throw new Error(err.message)
  }
  return res.json()
}

/**
 * DELETE /chats - clears all conversations for the signed-in user in MongoDB.
 */
export async function clearAllUserConversations() {
  const res = await apiFetch('/chats', { method: 'DELETE' })
  if (!res.ok) {
    const err = await parseError(res, 'Unable to clear conversations.')
    throw new Error(err.message)
  }
  return res.json()
}

/**
 * POST /chat - runs the research agent & persists both user query and AI reply in MongoDB.
 */
export async function sendChatQuery(
  {
    query,
    conversationId,
    retryMessageId,
    skipUserAppend = false,
    useRag = true,
    bypassCache = false,
  },
  signal
) {
  const res = await apiFetch('/chat', {
    method: 'POST',
    body: JSON.stringify({
      query,
      useRag,
      ...(bypassCache ? { bypassCache: true } : {}),
      ...(conversationId ? { conversationId } : {}),
      ...(retryMessageId ? { retryMessageId } : {}),
      ...(skipUserAppend ? { skipUserAppend: true } : {}),
    }),
    signal,
  })

  const rateLimit = extractRateLimitHeaders(res)
  const cacheStatus = res.headers.get('x-cache') || null
  const cacheStore = res.headers.get('x-cache-store') || null

  if (!res.ok) {
    const err = await parseError(
      res,
      res.status === 401
        ? 'Your session expired. Please sign in again.'
        : res.status === 429
          ? 'Rate limit reached. Please wait a moment and try again.'
          : `Backend returned status ${res.status}. Make sure the server is running.`
    )
    const error = new Error(err.message)
    error.serverData = err.data
    error.status = res.status
    error.rateLimit = rateLimit
    if (res.status === 429) {
      error.isRateLimited = true
      error.retryAfter = Number(err.data?.retryAfter) || rateLimit?.retryAfter || 30
    }
    throw error
  }

  const data = await res.json()
  return {
    content: normalizeAgentContent(data?.content ?? data),
    cached: Boolean(data?.cached) || cacheStatus === 'HIT',
    cacheStore,
    rateLimit,
    conversation: data?.conversation ?? null,
    userMessage: data?.userMessage ?? null,
    message: data?.message ?? null,
  }
}
