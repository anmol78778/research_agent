import { apiFetch } from './authApi'

/**
 * Fetches live trending news from GET /trending?category=all|ai|tech|world|research.
 * Powered by Ateve web search on the backend and cached in Redis (or memory fallback).
 */
export async function fetchTrendingNews({ category = 'all', refresh = false } = {}, signal) {
  const params = new URLSearchParams({ category })
  if (refresh) params.set('refresh', 'true')

  const res = await apiFetch(`/trending?${params.toString()}`, {
    method: 'GET',
    signal,
  })

  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(data?.error || 'Unable to load trending news.')
  }

  return res.json()
}
