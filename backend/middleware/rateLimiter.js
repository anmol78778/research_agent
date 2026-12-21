import { getRedisClient } from '../config/redis.js'

const memoryWindows = new Map()

// Atomic Lua script: increment counter and set expiry only on the first hit in the window
const REDIS_FIXED_WINDOW_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
return {current, ttl}
`

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return req.ip || req.socket?.remoteAddress || 'unknown'
}

function incrementMemoryWindow(key, windowMs) {
  const now = Date.now()
  let entry = memoryWindows.get(key)

  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + windowMs }
    memoryWindows.set(key, entry)
    // Lazy cleanup if map grows
    if (memoryWindows.size > 2000) {
      for (const [k, v] of memoryWindows.entries()) {
        if (v.resetAt <= now) memoryWindows.delete(k)
      }
    }
    return { count: 1, ttlMs: windowMs }
  }

  entry.count += 1
  return { count: entry.count, ttlMs: Math.max(0, entry.resetAt - now) }
}

/**
 * Creates a Redis-backed fixed-window rate limiter middleware with transparent
 * in-memory fallback when Redis is unavailable.
 */
export function createRateLimiter({
  scope = 'global',
  windowMs = 60_000,
  max = 60,
  keyGenerator,
  skip,
  message,
}) {
  return async function rateLimitMiddleware(req, res, next) {
    if (typeof skip === 'function' && skip(req)) {
      return next()
    }

    const identity =
      typeof keyGenerator === 'function'
        ? keyGenerator(req)
        : req.auth?.user?.id || getClientIp(req)

    const key = `rl:${scope}:${identity}`
    const redis = getRedisClient()

    let count = 1
    let ttlMs = windowMs
    let store = 'memory'

    if (redis) {
      try {
        const result = await redis.eval(REDIS_FIXED_WINDOW_LUA, 1, key, String(windowMs))
        count = Number(result?.[0] ?? 1)
        const rawTtl = Number(result?.[1] ?? windowMs)
        ttlMs = rawTtl > 0 ? rawTtl : windowMs
        store = 'redis'
      } catch (err) {
        console.warn(`[rateLimit:${scope}] Redis error, using fallback:`, err.message)
        const mem = incrementMemoryWindow(key, windowMs)
        count = mem.count
        ttlMs = mem.ttlMs
        store = 'memory'
      }
    } else {
      const mem = incrementMemoryWindow(key, windowMs)
      count = mem.count
      ttlMs = mem.ttlMs
    }

    const remaining = Math.max(0, max - count)
    const resetUnixSec = Math.ceil((Date.now() + ttlMs) / 1000)

    res.setHeader('X-RateLimit-Limit', String(max))
    res.setHeader('X-RateLimit-Remaining', String(remaining))
    res.setHeader('X-RateLimit-Reset', String(resetUnixSec))
    res.setHeader('X-RateLimit-Store', store)

    if (count > max) {
      const retryAfterSec = Math.max(1, Math.ceil(ttlMs / 1000))
      res.setHeader('Retry-After', String(retryAfterSec))
      return res.status(429).json({
        error:
          message ||
          `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
        code: 'RATE_LIMIT_EXCEEDED',
        scope,
        limit: max,
        retryAfter: retryAfterSec,
      })
    }

    return next()
  }
}

export const globalLimiter = createRateLimiter({
  scope: 'global',
  windowMs: 60_000,
  max: 120,
  keyGenerator: (req) => getClientIp(req),
  skip: (req) => req.path === '/',
  message: 'Too many requests from this IP. Please slow down and try again shortly.',
})

export const authLimiter = createRateLimiter({
  scope: 'auth',
  windowMs: 15 * 60_000,
  max: 15,
  keyGenerator: (req) => getClientIp(req),
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
})

export const chatLimiter = createRateLimiter({
  scope: 'chat',
  windowMs: 60_000,
  max: 20,
  keyGenerator: (req) => req.auth?.user?.id || getClientIp(req),
  message: 'Chat rate limit reached (20 requests/min). Please wait a moment before sending another query.',
})

export const ragIngestLimiter = createRateLimiter({
  scope: 'rag-ingest',
  windowMs: 5 * 60_000,
  max: 10,
  keyGenerator: (req) => req.auth?.user?.id || getClientIp(req),
  message: 'Knowledge Base upload limit reached (10 sources / 5 min). Please wait before adding more.',
})

export const ragSearchLimiter = createRateLimiter({
  scope: 'rag-search',
  windowMs: 60_000,
  max: 30,
  keyGenerator: (req) => req.auth?.user?.id || getClientIp(req),
  message: 'Too many retrieval search requests. Please wait a moment.',
})
