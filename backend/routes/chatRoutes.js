import express from 'express'
import mongoose from 'mongoose'
import graph from '../graph.js'
import Conversation, {
  formatConversationFull,
  formatConversationSummary,
  formatMessageDoc,
} from '../models/Conversation.js'
import { requireAuth } from '../auth/middleware.js'
import { buildRagSystemPrompt, retrieveRelevantChunks } from '../services/ragService.js'
import {
  cacheDelByPattern,
  cacheGet,
  cacheSet,
  clearUserAllCache,
  getCacheStats,
  hashCacheKey,
  invalidateUserChatCache,
  setCacheHeaders,
} from '../services/cacheService.js'
import { chatLimiter } from '../middleware/rateLimiter.js'

const router = express.Router()

function deriveTitle(query) {
  const cleaned = String(query || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'New research'
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}…` : cleaned
}

function normalizeAgentContent(payload) {
  if (typeof payload === 'string') return payload.trim()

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

// All chat routes require an active JWT session
router.use(requireAuth)

// GET /cache/status - inspect active cache store & Redis connection status
router.get('/cache/status', (req, res) => {
  return res.json(getCacheStats())
})

// DELETE /cache/clear - clear current user's cached chats, RAG search & AI replies
router.delete('/cache/clear', async (req, res) => {
  try {
    await clearUserAllCache(req.auth.user.id)
    return res.json({ message: 'Your cache has been cleared.' })
  } catch (error) {
    console.error('[cache] clear error:', error)
    return res.status(500).json({ error: 'Unable to clear cache.' })
  }
})

// GET /chats - list all conversations for the signed-in user (cached 120s)
router.get('/chats', async (req, res) => {
  try {
    const cacheKey = `cache:chats:${req.auth.user.id}`
    const cached = await cacheGet(cacheKey)
    if (cached) {
      setCacheHeaders(res, 'HIT')
      return res.json(cached)
    }

    const docs = await Conversation.find({ userId: req.auth.user.id })
      .sort({ updatedAt: -1 })
      .lean()

    const payload = {
      conversations: docs.map(formatConversationSummary),
    }

    await cacheSet(cacheKey, payload, 120)
    setCacheHeaders(res, 'MISS')
    return res.json(payload)
  } catch (error) {
    console.error('[chats] list error:', error)
    return res.status(500).json({ error: 'Unable to load conversations.' })
  }
})

// GET /chats/:chatId - get a single conversation with all messages (cached 120s)
router.get('/chats/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params
    if (!mongoose.isValidObjectId(chatId)) {
      return res.status(404).json({ error: 'Conversation not found.' })
    }

    const cacheKey = `cache:chat:${req.auth.user.id}:${chatId}`
    const cached = await cacheGet(cacheKey)
    if (cached) {
      setCacheHeaders(res, 'HIT')
      return res.json(cached)
    }

    const doc = await Conversation.findOne({
      _id: chatId,
      userId: req.auth.user.id,
    }).lean()

    if (!doc) {
      return res.status(404).json({ error: 'Conversation not found.' })
    }

    const payload = {
      conversation: formatConversationFull(doc),
    }

    await cacheSet(cacheKey, payload, 120)
    setCacheHeaders(res, 'MISS')
    return res.json(payload)
  } catch (error) {
    console.error('[chats] get error:', error)
    return res.status(500).json({ error: 'Unable to load conversation.' })
  }
})

// PATCH /chats/:chatId - rename a conversation
router.patch('/chats/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : ''

    if (!mongoose.isValidObjectId(chatId)) {
      return res.status(404).json({ error: 'Conversation not found.' })
    }
    if (!title || title.length > 120) {
      return res.status(400).json({ error: 'Title must be between 1 and 120 characters.' })
    }

    const doc = await Conversation.findOneAndUpdate(
      { _id: chatId, userId: req.auth.user.id },
      { $set: { title } },
      { new: true }
    ).lean()

    if (!doc) {
      return res.status(404).json({ error: 'Conversation not found.' })
    }

    await invalidateUserChatCache(req.auth.user.id, chatId)
    return res.json({
      conversation: formatConversationSummary(doc),
    })
  } catch (error) {
    console.error('[chats] rename error:', error)
    return res.status(500).json({ error: 'Unable to rename conversation.' })
  }
})

// DELETE /chats/:chatId - delete one conversation
router.delete('/chats/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params
    if (!mongoose.isValidObjectId(chatId)) {
      return res.status(404).json({ error: 'Conversation not found.' })
    }

    const deleted = await Conversation.findOneAndDelete({
      _id: chatId,
      userId: req.auth.user.id,
    })

    if (!deleted) {
      return res.status(404).json({ error: 'Conversation not found.' })
    }

    await invalidateUserChatCache(req.auth.user.id, chatId)
    return res.json({ message: 'Conversation deleted.', id: chatId })
  } catch (error) {
    console.error('[chats] delete error:', error)
    return res.status(500).json({ error: 'Unable to delete conversation.' })
  }
})

// DELETE /chats - clear all conversations for the signed-in user
router.delete('/chats', async (req, res) => {
  try {
    const result = await Conversation.deleteMany({ userId: req.auth.user.id })
    await Promise.all([
      invalidateUserChatCache(req.auth.user.id),
      cacheDelByPattern(`cache:chat:${req.auth.user.id}:*`),
    ])
    return res.json({
      message: 'All conversations deleted.',
      deletedCount: result.deletedCount ?? 0,
    })
  } catch (error) {
    console.error('[chats] clear all error:', error)
    return res.status(500).json({ error: 'Unable to clear conversations.' })
  }
})

// POST /chat - rate limited (20/min/user) + cached identical queries (300s)
router.post('/chat', chatLimiter, async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : ''
  const incomingConvId =
    typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : ''
  const retryMessageId =
    typeof req.body?.retryMessageId === 'string' ? req.body.retryMessageId.trim() : ''
  const skipUserAppend = Boolean(req.body?.skipUserAppend)
  const useRag = req.body?.useRag !== false
  const bypassCache = Boolean(req.body?.bypassCache) || Boolean(retryMessageId)

  if (!query) {
    return res.status(400).json({ error: 'Query is required.' })
  }

  let conversation = null
  try {
    if (incomingConvId && mongoose.isValidObjectId(incomingConvId)) {
      conversation = await Conversation.findOne({
        _id: incomingConvId,
        userId: req.auth.user.id,
      })
    }

    if (!conversation) {
      conversation = new Conversation({
        userId: req.auth.user.id,
        title: deriveTitle(query),
        messages: [],
      })
    } else if (conversation.messages.length === 0) {
      conversation.title = deriveTitle(query)
    }

    if (retryMessageId && mongoose.isValidObjectId(retryMessageId)) {
      conversation.messages = conversation.messages.filter(
        (m) => m._id.toString() !== retryMessageId
      )
    }

    let savedUserMsgDoc = null
    if (!skipUserAppend || conversation.messages.length === 0) {
      conversation.messages.push({
        role: 'user',
        content: query,
        createdAt: new Date(),
      })
      savedUserMsgDoc = conversation.messages[conversation.messages.length - 1]
    }

    await conversation.save()

    const replyCacheKey = `cache:chat:reply:${req.auth.user.id}:${hashCacheKey(
      query.toLowerCase().replace(/\s+/g, ' '),
      useRag ? 'rag' : 'norag'
    )}`

    let normalizedContent = ''
    let sourceRefs = []
    let fromCache = false

    if (!bypassCache) {
      const cachedReply = await cacheGet(replyCacheKey)
      if (cachedReply?.content) {
        normalizedContent = cachedReply.content
        sourceRefs = Array.isArray(cachedReply.sources) ? cachedReply.sources : []
        fromCache = true
      }
    }

    if (!fromCache) {
      // Non-intrusive RAG retrieval (runs only if useRag !== false and user has KB docs)
      let ragChunks = []
      if (useRag) {
        try {
          ragChunks = await retrieveRelevantChunks({
            userId: req.auth.user.id,
            query,
            topK: 4,
            minScore: 0.42,
          })
        } catch (ragErr) {
          console.warn('[chat] RAG retrieval skipped due to error:', ragErr.message)
          ragChunks = []
        }
      }

      const graphMessages =
        ragChunks.length > 0
          ? [
              { role: 'system', content: buildRagSystemPrompt(ragChunks) },
              { role: 'user', content: query },
            ]
          : [{ role: 'user', content: query }]

      // Invoke LangGraph research agent (existing web_search & fetch_url tools stay untouched)
      const aiMsg = await graph.invoke({ messages: graphMessages })
      const rawContent = aiMsg.messages[aiMsg.messages.length - 1].content
      normalizedContent = normalizeAgentContent(rawContent)

      sourceRefs = ragChunks.map((c) => ({
        documentId: c.documentId,
        title: c.title,
        sourceType: c.sourceType,
        sourceUrl: c.sourceUrl || '',
        snippet: c.content.slice(0, 260),
        score: c.score,
      }))

      // Cache identical query reply for 5 minutes (saves Gemini + Ateve quota)
      await cacheSet(
        replyCacheKey,
        { content: normalizedContent, sources: sourceRefs },
        300
      )
    }

    conversation.messages.push({
      role: 'assistant',
      content: normalizedContent,
      sources: sourceRefs,
      cached: fromCache,
      createdAt: new Date(),
    })
    const savedAssistantMsgDoc = conversation.messages[conversation.messages.length - 1]
    await conversation.save()
    await invalidateUserChatCache(req.auth.user.id, conversation._id.toString())

    setCacheHeaders(res, fromCache ? 'HIT' : 'MISS')
    console.log(
      `[chat] user=${req.auth.user.email} conv=${conversation._id} cache=${
        fromCache ? 'HIT' : 'MISS'
      } rag=${sourceRefs.length} query="${query.slice(0, 80)}"`
    )

    return res.json({
      content: normalizedContent,
      cached: fromCache,
      conversation: formatConversationSummary(conversation),
      userMessage: savedUserMsgDoc ? formatMessageDoc(savedUserMsgDoc) : null,
      message: formatMessageDoc(savedAssistantMsgDoc),
    })
  } catch (error) {
    console.error('[chat] error:', error)
    const errMessage =
      'The research agent encountered an error while processing your request.'

    // Persist the error bubble so conversation state stays consistent with MongoDB
    if (conversation) {
      try {
        conversation.messages.push({
          role: 'error',
          content: errMessage,
          createdAt: new Date(),
        })
        const savedErrorDoc = conversation.messages[conversation.messages.length - 1]
        await conversation.save()
        await invalidateUserChatCache(req.auth.user.id, conversation._id.toString())
        return res.status(500).json({
          error: errMessage,
          conversation: formatConversationSummary(conversation),
          message: formatMessageDoc(savedErrorDoc),
        })
      } catch (saveErr) {
        console.error('[chat] failed to persist error message:', saveErr)
      }
    }

    return res.status(500).json({ error: errMessage })
  }
})

export default router
