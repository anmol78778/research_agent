import crypto from 'node:crypto'
import { getRedisClient, getRedisStatus } from '../config/redis.js'

const MAX_MEMORY_ENTRIES = 500
const memoryCache = new Map()

function pruneMemoryCache() {
  const now = Date.now()
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(k)
    }
  }
  while (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value
    if (oldestKey === undefined) break
    memoryCache.delete(oldestKey)
  }
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped}$`)
}

export function hashCacheKey(...parts) {
  return crypto
    .createHash('sha256')
    .update(parts.map((p) => String(p ?? '')).join('|'))
    .digest('hex')
    .slice(0, 24)
}

export function getActiveCacheStoreName() {
  return getRedisStatus().mode === 'redis' ? 'redis' : 'memory'
}

export function setCacheHeaders(res, status) {
  res.setHeader('X-Cache', status)
  res.setHeader('X-Cache-Store', getActiveCacheStoreName())
}

export async function cacheGet(key) {
  const redis = getRedisClient()
  if (redis) {
    try {
      const raw = await redis.get(key)
      if (raw === null) return null
      return JSON.parse(raw)
    } catch (err) {
      console.warn('[cache] Redis GET failed, falling back:', err.message)
    }
  }

  const entry = memoryCache.get(key)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key)
    return null
  }
  return entry.value
}

export async function cacheSet(key, value, ttlSeconds = 120) {
  const ttl = Math.max(1, Math.floor(ttlSeconds))
  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.set(key, JSON.stringify(value), 'EX', ttl)
      return true
    } catch (err) {
      console.warn('[cache] Redis SET failed, falling back:', err.message)
    }
  }

  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    pruneMemoryCache()
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttl * 1000,
  })
  return true
}

export async function cacheDel(...keys) {
  const validKeys = keys.filter(Boolean)
  if (validKeys.length === 0) return

  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.del(...validKeys)
    } catch (err) {
      console.warn('[cache] Redis DEL failed:', err.message)
    }
  }

  for (const key of validKeys) {
    memoryCache.delete(key)
  }
}

/**
 * Safely invalidates keys matching a glob pattern using non-blocking SCAN in Redis
 * (never uses blocking KEYS *).
 */
export async function cacheDelByPattern(pattern) {
  const redis = getRedisClient()
  if (redis) {
    try {
      let cursor = '0'
      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100)
        cursor = nextCursor
        if (Array.isArray(keys) && keys.length > 0) {
          await redis.del(...keys)
        }
      } while (cursor !== '0')
    } catch (err) {
      console.warn('[cache] Redis SCAN/DEL failed:', err.message)
    }
  }

  const regex = globToRegExp(pattern)
  for (const key of memoryCache.keys()) {
    if (regex.test(key)) {
      memoryCache.delete(key)
    }
  }
}

export async function invalidateUserChatCache(userId, conversationId = null) {
  const tasks = [cacheDel(`cache:chats:${userId}`)]
  if (conversationId) {
    tasks.push(cacheDel(`cache:chat:${userId}:${conversationId}`))
  }
  await Promise.all(tasks)
}

export async function invalidateUserRagCache(userId) {
  await Promise.all([
    cacheDel(`cache:rag:docs:${userId}`),
    cacheDelByPattern(`cache:rag:search:${userId}:*`),
    cacheDelByPattern(`cache:chat:reply:${userId}:*`),
  ])
}

export async function clearUserAllCache(userId) {
  await Promise.all([
    cacheDel(`cache:chats:${userId}`, `cache:rag:docs:${userId}`),
    cacheDelByPattern(`cache:chat:${userId}:*`),
    cacheDelByPattern(`cache:chat:reply:${userId}:*`),
    cacheDelByPattern(`cache:rag:search:${userId}:*`),
  ])
}

export function getCacheStats() {
  pruneMemoryCache()
  const redisStatus = getRedisStatus()
  return {
    store: redisStatus.mode,
    redisConnected: redisStatus.connected,
    redisConfigured: redisStatus.configured,
    memoryFallbackEntries: memoryCache.size,
  }
}
