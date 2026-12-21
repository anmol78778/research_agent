import express from 'express'
import ateve from '../config/ateve.js'
import { requireAuth } from '../auth/middleware.js'
import { cacheGet, cacheSet, setCacheHeaders } from '../services/cacheService.js'
import { createRateLimiter } from '../middleware/rateLimiter.js'

const router = express.Router()

const CACHE_TTL_SECONDS = 20 * 60 // 20 minutes shared cache

const CATEGORY_QUERIES = {
  ai: {
    label: 'AI',
    query: 'latest artificial intelligence breakthroughs news today',
  },
  tech: {
    label: 'Tech',
    query: 'breaking technology and software industry news today',
  },
  world: {
    label: 'World',
    query: 'top world news headlines today',
  },
  research: {
    label: 'Research',
    query: 'latest science and technology research discoveries news',
  },
}

const trendingLimiter = createRateLimiter({
  scope: 'trending',
  windowMs: 60_000,
  max: 30,
  message: 'Too many news refresh requests. Please wait a moment.',
})

const trendingRefreshLimiter = createRateLimiter({
  scope: 'trending-refresh',
  windowMs: 60_000,
  max: 4,
  message: 'Please wait a bit before refreshing live news again.',
})

function extractDomain(rawUrl = '') {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '')
  } catch {
    return 'web'
  }
}

function cleanSnippet(raw = '') {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length <= 190) return cleaned
  return `${cleaned.slice(0, 187).trim()}…`
}

function cleanTitle(raw = '') {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractValidImage(item) {
  const imgs = Array.isArray(item?.images) ? item.images : []
  for (const img of imgs) {
    const candidate = typeof img === 'string' ? img : img?.url
    if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate)) {
      return candidate
    }
  }
  return ''
}

function normalizeItems(rawResults, category) {
  const list = Array.isArray(rawResults)
    ? rawResults
    : Array.isArray(rawResults?.results)
      ? rawResults.results
      : []

  const seenUrls = new Set()
  const items = []

  for (const entry of list) {
    const url = typeof entry?.url === 'string' ? entry.url.trim() : ''
    const title = cleanTitle(entry?.title)
    if (!url || !title || !/^https?:\/\//i.test(url)) continue

    const dedupeKey = url.toLowerCase().replace(/\/+$/, '')
    if (seenUrls.has(dedupeKey)) continue
    seenUrls.add(dedupeKey)

    const source = extractDomain(url)
    const snippet = cleanSnippet(entry?.snippet || entry?.description || '')
    const publishedAt =
      typeof entry?.publishedAt === 'string' && !Number.isNaN(Date.parse(entry.publishedAt))
        ? entry.publishedAt
        : null

    items.push({
      id: `${category}-${Buffer.from(dedupeKey).toString('base64url').slice(0, 18)}`,
      category,
      categoryLabel: CATEGORY_QUERIES[category]?.label || 'News',
      title,
      url,
      source,
      snippet,
      publishedAt,
      image: extractValidImage(entry),
      prompt: `Research and summarize this news story in detail with key takeaways and why it matters: "${title}" (${url})`,
    })
  }

  // Sort newest first when publishedAt timestamps are available
  items.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0
    return tb - ta
  })

  return items
}

async function fetchCategoryNews(category, maxResults = 6) {
  const config = CATEGORY_QUERIES[category]
  if (!config) return []

  const response = await ateve.search({
    query: config.query,
    maxResults,
    safeSearch: true,
  })

  return normalizeItems(response, category)
}

async function fetchMixedFeed() {
  const categories = ['ai', 'tech', 'world', 'research']
  const settled = await Promise.allSettled(
    categories.map((cat) => fetchCategoryNews(cat, 3))
  )

  const buckets = []
  for (const res of settled) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      buckets.push(res.value)
    }
  }

  // Round-robin interleave so every field is represented near the top
  const combined = []
  const seen = new Set()
  const maxLen = buckets.reduce((m, b) => Math.max(m, b.length), 0)

  for (let i = 0; i < maxLen && combined.length < 6; i++) {
    for (const bucket of buckets) {
      const item = bucket[i]
      if (!item) continue
      const key = item.url.toLowerCase().replace(/\/+$/, '')
      if (seen.has(key)) continue
      seen.add(key)
      combined.push(item)
      if (combined.length >= 6) break
    }
  }

  return combined
}

// Protect all trending endpoints with JWT session auth + light rate limit
router.use(requireAuth, trendingLimiter)

// GET /trending?category=all|ai|tech|world|research&refresh=true|false
router.get('/', async (req, res, next) => {
  const rawCategory = String(req.query?.category || 'all').toLowerCase().trim()
  const category =
    rawCategory === 'all' || Object.prototype.hasOwnProperty.call(CATEGORY_QUERIES, rawCategory)
      ? rawCategory
      : 'all'
  const shouldRefresh = req.query?.refresh === 'true'

  if (shouldRefresh) {
    return trendingRefreshLimiter(req, res, () => handleTrending(req, res, category, true))
  }
  return handleTrending(req, res, category, false)
})

async function handleTrending(req, res, category, shouldRefresh) {
  const cacheKey = `cache:trending:${category}`

  try {
    if (!shouldRefresh) {
      const cached = await cacheGet(cacheKey)
      if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
        setCacheHeaders(res, 'HIT')
        return res.json({ ...cached, cached: true })
      }
    }

    const items =
      category === 'all'
        ? await fetchMixedFeed()
        : (await fetchCategoryNews(category, 6)).slice(0, 6)

    const payload = {
      category,
      updatedAt: new Date().toISOString(),
      items,
      cached: false,
    }

    if (items.length > 0) {
      await cacheSet(cacheKey, payload, CACHE_TTL_SECONDS)
    }

    setCacheHeaders(res, 'MISS')
    return res.json(payload)
  } catch (error) {
    console.error(`[trending:${category}] error:`, error.message)
    // Try serving stale cache if Ateve fails temporarily
    const fallback = await cacheGet(cacheKey)
    if (fallback && Array.isArray(fallback.items) && fallback.items.length > 0) {
      setCacheHeaders(res, 'HIT')
      return res.json({ ...fallback, cached: true })
    }
    return res.status(502).json({
      error: 'Unable to fetch live trending news right now. Please try again shortly.',
      items: [],
    })
  }
}

export default router
