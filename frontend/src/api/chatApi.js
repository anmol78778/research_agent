const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

/**
 * Normalizes LangChain/Gemini message content returned by POST /chat.
 * Backend currently returns: res.json(aiMsg.messages[aiMsg.messages.length - 1].content)
 * Which can be a plain string or an array of content parts (e.g. [{ type: 'text', text: '...' }]).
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

/**
 * Checks GET / on the backend (returns { message: "healthy" }).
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
 * Sends a user query to POST /chat with body { query }.
 */
export async function sendChatQuery(query, signal) {
  const res = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
    signal,
  })

  if (!res.ok) {
    let detail = ''
    try {
      const text = await res.text()
      detail = text.length > 240 ? `${text.slice(0, 240)}...` : text
    } catch {
      detail = ''
    }
    throw new Error(
      detail
        ? `Request failed (${res.status}): ${detail}`
        : `Backend returned status ${res.status}. Make sure the server is running.`
    )
  }

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await res.json() : await res.text()
  return normalizeAgentContent(data)
}
