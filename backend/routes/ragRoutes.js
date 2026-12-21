import express from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import ateve from '../config/ateve.js'
import { EMBEDDING_MODEL, isEmbeddingsConfigured } from '../config/embeddings.js'
import KnowledgeDoc from '../models/KnowledgeDoc.js'
import KnowledgeChunk from '../models/KnowledgeChunk.js'
import { requireAuth } from '../auth/middleware.js'
import {
  extractTextFromFetchResponse,
  extractTextFromUploadedFile,
  ingestDocument,
  retrieveRelevantChunks,
} from '../services/ragService.js'
import {
  cacheGet,
  cacheSet,
  hashCacheKey,
  invalidateUserRagCache,
  setCacheHeaders,
} from '../services/cacheService.js'
import { ragIngestLimiter, ragSearchLimiter } from '../middleware/rateLimiter.js'

const router = express.Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max upload size
  },
})

// All RAG routes require a valid JWT session
router.use(requireAuth)

// GET /rag/status
router.get('/status', async (req, res) => {
  try {
    const [documentCount, chunkCount] = await Promise.all([
      KnowledgeDoc.countDocuments({ userId: req.auth.user.id }),
      KnowledgeChunk.countDocuments({ userId: req.auth.user.id }),
    ])

    return res.json({
      ready: isEmbeddingsConfigured(),
      embeddingModel: EMBEDDING_MODEL,
      vectorStore: 'mongodb',
      documentCount,
      chunkCount,
    })
  } catch (error) {
    console.error('[rag] status error:', error)
    return res.status(500).json({ error: 'Unable to fetch knowledge base status.' })
  }
})

// GET /rag/documents (cached 180s per user)
router.get('/documents', async (req, res) => {
  try {
    const cacheKey = `cache:rag:docs:${req.auth.user.id}`
    const cached = await cacheGet(cacheKey)
    if (cached) {
      setCacheHeaders(res, 'HIT')
      return res.json(cached)
    }

    const docs = await KnowledgeDoc.find({ userId: req.auth.user.id }).sort({ createdAt: -1 })
    const totalChunks = docs.reduce((sum, d) => sum + (d.chunkCount || 0), 0)

    const payload = {
      documents: docs.map((d) => d.toSafeJSON()),
      totalChunks,
      embeddingModel: EMBEDDING_MODEL,
      ready: isEmbeddingsConfigured(),
    }

    await cacheSet(cacheKey, payload, 180)
    setCacheHeaders(res, 'MISS')
    return res.json(payload)
  } catch (error) {
    console.error('[rag] list docs error:', error)
    return res.status(500).json({ error: 'Unable to load knowledge base documents.' })
  }
})

// POST /rag/documents/text
router.post('/documents/text', ragIngestLimiter, async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : ''
    const content = typeof req.body?.content === 'string' ? req.body.content : ''

    if (!title) {
      return res.status(400).json({ error: 'Document title is required.' })
    }
    if (!content.trim()) {
      return res.status(400).json({ error: 'Document content is required.' })
    }

    const doc = await ingestDocument({
      userId: req.auth.user.id,
      title,
      text: content,
      sourceType: 'text',
    })

    await invalidateUserRagCache(req.auth.user.id)
    return res.status(201).json({ document: doc })
  } catch (error) {
    console.error('[rag] ingest text error:', error)
    return res.status(400).json({ error: error.message || 'Unable to index text note.' })
  }
})

// POST /rag/documents/url (reuses existing Ateve fetch API key)
router.post('/documents/url', ragIngestLimiter, async (req, res) => {
  try {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : ''
    const customTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : ''

    let parsedUrl
    try {
      parsedUrl = new URL(url)
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new Error('Invalid protocol')
      }
    } catch {
      return res.status(400).json({ error: 'Please enter a valid http(s) URL.' })
    }

    const fetchRes = await ateve.fetch({ url: parsedUrl.href })
    const extractedText = extractTextFromFetchResponse(fetchRes)
    if (!extractedText || extractedText.length < 20) {
      return res.status(400).json({ error: 'Could not extract readable text from that URL.' })
    }

    const derivedTitle =
      customTitle ||
      (typeof fetchRes?.title === 'string' && fetchRes.title.trim()) ||
      parsedUrl.hostname + (parsedUrl.pathname !== '/' ? parsedUrl.pathname : '')

    const doc = await ingestDocument({
      userId: req.auth.user.id,
      title: derivedTitle,
      text: extractedText,
      sourceType: 'url',
      sourceUrl: parsedUrl.href,
    })

    await invalidateUserRagCache(req.auth.user.id)
    return res.status(201).json({ document: doc })
  } catch (error) {
    console.error('[rag] ingest url error:', error)
    return res.status(400).json({ error: error.message || 'Unable to import and index URL.' })
  }
})

// POST /rag/documents/upload (supports .pdf, .txt, .md, .csv, .json, .yaml)
router.post('/documents/upload', ragIngestLimiter, (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      const msg =
        uploadErr.code === 'LIMIT_FILE_SIZE'
          ? 'File is too large. Maximum allowed size is 10 MB.'
          : uploadErr.message || 'File upload failed.'
      return res.status(400).json({ error: msg })
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a file to upload.' })
      }

      const customTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : ''
      const extractedText = await extractTextFromUploadedFile(req.file)

      const doc = await ingestDocument({
        userId: req.auth.user.id,
        title: customTitle || req.file.originalname,
        text: extractedText,
        sourceType: 'file',
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
      })

      await invalidateUserRagCache(req.auth.user.id)
      return res.status(201).json({ document: doc })
    } catch (error) {
      console.error('[rag] upload error:', error)
      return res.status(400).json({ error: error.message || 'Unable to process uploaded file.' })
    }
  })
})

// GET /rag/documents/:docId/chunks
router.get('/documents/:docId/chunks', async (req, res) => {
  try {
    const { docId } = req.params
    if (!mongoose.isValidObjectId(docId)) {
      return res.status(404).json({ error: 'Document not found.' })
    }

    const doc = await KnowledgeDoc.findOne({
      _id: docId,
      userId: req.auth.user.id,
    }).lean()

    if (!doc) {
      return res.status(404).json({ error: 'Document not found.' })
    }

    const chunks = await KnowledgeChunk.find({
      documentId: doc._id,
      userId: req.auth.user.id,
    })
      .sort({ chunkIndex: 1 })
      .select('chunkIndex content createdAt')
      .lean()

    return res.json({
      chunks: chunks.map((c) => ({
        id: c._id.toString(),
        chunkIndex: c.chunkIndex,
        content: c.content,
      })),
    })
  } catch (error) {
    console.error('[rag] chunks error:', error)
    return res.status(500).json({ error: 'Unable to load document chunks.' })
  }
})

// DELETE /rag/documents/:docId
router.delete('/documents/:docId', async (req, res) => {
  try {
    const { docId } = req.params
    if (!mongoose.isValidObjectId(docId)) {
      return res.status(404).json({ error: 'Document not found.' })
    }

    const doc = await KnowledgeDoc.findOneAndDelete({
      _id: docId,
      userId: req.auth.user.id,
    })

    if (!doc) {
      return res.status(404).json({ error: 'Document not found.' })
    }

    await KnowledgeChunk.deleteMany({
      documentId: doc._id,
      userId: req.auth.user.id,
    })

    await invalidateUserRagCache(req.auth.user.id)
    return res.json({ message: 'Document removed from knowledge base.', id: docId })
  } catch (error) {
    console.error('[rag] delete doc error:', error)
    return res.status(500).json({ error: 'Unable to delete document.' })
  }
})

// POST /rag/search - semantic retrieval sandbox (cached 300s per user+query)
router.post('/search', ragSearchLimiter, async (req, res) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : ''
    const rawTopK = Number(req.body?.topK)
    const topK = Number.isFinite(rawTopK) ? Math.min(Math.max(Math.round(rawTopK), 1), 10) : 5

    if (!query) {
      return res.status(400).json({ error: 'Search query is required.' })
    }

    const cacheKey = `cache:rag:search:${req.auth.user.id}:${hashCacheKey(query.toLowerCase(), topK, 0.2)}`
    const cached = await cacheGet(cacheKey)
    if (cached) {
      setCacheHeaders(res, 'HIT')
      return res.json({ results: cached })
    }

    const results = await retrieveRelevantChunks({
      userId: req.auth.user.id,
      query,
      topK,
      minScore: 0.2,
    })

    await cacheSet(cacheKey, results, 300)
    setCacheHeaders(res, 'MISS')
    return res.json({ results })
  } catch (error) {
    console.error('[rag] search error:', error)
    return res.status(500).json({ error: error.message || 'Semantic search failed.' })
  }
})

export default router
