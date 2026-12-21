import Redis from 'ioredis'
import dotenv from 'dotenv'

dotenv.config()

let redisClient = null
let isReady = false
let hasLoggedFallback = false

export function isRedisConfigured() {
  return Boolean(process.env.REDIS_URL?.trim())
}

export async function connectRedis() {
  const url = process.env.REDIS_URL?.trim()
  if (!url) {
    if (!hasLoggedFallback) {
      hasLoggedFallback = true
      console.log(
        '[redis] REDIS_URL not configured — using in-memory fallback for caching & rate limiting.'
      )
    }
    return null
  }

  if (redisClient) return isReady ? redisClient : null

  const useTls = url.startsWith('rediss://')

  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 4000,
    ...(useTls ? { tls: {} } : {}),
    retryStrategy(times) {
      if (times > 5) return null // Stop spamming reconnects when Redis is offline
      return Math.min(times * 500, 3000)
    },
  })

  client.on('ready', () => {
    isReady = true
    console.log('[redis] Connected and ready.')
  })

  client.on('error', (err) => {
    if (isReady || !hasLoggedFallback) {
      hasLoggedFallback = true
      console.warn(`[redis] Unavailable (${err.message}). Falling back to in-memory store.`)
    }
    isReady = false
  })

  client.on('end', () => {
    isReady = false
  })

  redisClient = client

  try {
    await client.connect()
    await client.ping()
    isReady = true
    return client
  } catch (err) {
    isReady = false
    if (!hasLoggedFallback) {
      hasLoggedFallback = true
      console.warn(`[redis] Could not connect (${err.message}). Using in-memory fallback.`)
    }
    return null
  }
}

export function getRedisClient() {
  return isReady && redisClient ? redisClient : null
}

export function getRedisStatus() {
  const configured = isRedisConfigured()
  if (isReady && redisClient) {
    return {
      configured,
      connected: true,
      mode: 'redis',
    }
  }
  return {
    configured,
    connected: false,
    mode: 'memory-fallback',
  }
}

export async function disconnectRedis() {
  if (!redisClient) return
  try {
    await redisClient.quit()
  } catch {
    redisClient.disconnect()
  } finally {
    redisClient = null
    isReady = false
  }
}
