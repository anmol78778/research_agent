import { extractText as extractPdfText } from 'unpdf'
import KnowledgeDoc from '../models/KnowledgeDoc.js'
import KnowledgeChunk from '../models/KnowledgeChunk.js'
import { EMBEDDING_MODEL, embedDocuments, embedQuery } from '../config/embeddings.js'

const MAX_DOC_CHARS = 250_000
const MAX_CHUNKS_PER_DOC = 150
const DEFAULT_CHUNK_SIZE = 900
const DEFAULT_CHUNK_OVERLAP = 160

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.json', '.log', '.xml', '.html', '.yml', '.yaml'])

/**
 * Cleans normalized plain text while keeping paragraph breaks meaningful.
 */
export function normalizeText(raw = '') {
  return String(raw)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\t ]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Splits text into overlapping chunks preferring paragraph and sentence boundaries.
 */
export function chunkText(
  rawText,
  { chunkSize = DEFAULT_CHUNK_SIZE, overlap = DEFAULT_CHUNK_OVERLAP, maxChunks = MAX_CHUNKS_PER_DOC } = {}
) {
  const text = normalizeText(rawText)
  if (!text) return []

  if (text.length <= chunkSize) {
    return [text]
  }

  const chunks = []
  let start = 0

  while (start < text.length && chunks.length < maxChunks) {
    let end = Math.min(start + chunkSize, text.length)

    if (end < text.length) {
      const windowStart = Math.max(start + Math.floor(chunkSize * 0.55), start + 1)
      const slice = text.slice(windowStart, end)

      // Prefer breaking on paragraph boundary, then sentence end, then whitespace
      const paraBreak = slice.lastIndexOf('\n\n')
      const lineBreak = slice.lastIndexOf('\n')
      const sentenceBreak = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('? '),
        slice.lastIndexOf('! ')
      )
      const spaceBreak = slice.lastIndexOf(' ')

      if (paraBreak !== -1) {
        end = windowStart + paraBreak + 2
      } else if (sentenceBreak !== -1) {
        end = windowStart + sentenceBreak + 2
      } else if (lineBreak !== -1) {
        end = windowStart + lineBreak + 1
      } else if (spaceBreak !== -1) {
        end = windowStart + spaceBreak + 1
      }
    }

    const piece = text.slice(start, end).trim()
    if (piece.length >= 20) {
      chunks.push(piece)
    }

    if (end >= text.length) break
    const nextStart = end - overlap
    start = nextStart > start ? nextStart : end
  }

  return chunks
}

/**
 * Exact cosine similarity between two numeric vectors.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0
  }

  let dot = 0
  let normA = 0
  let normB = 0

  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i]
    const b = vecB[i]
    dot += a * b
    normA += a * a
    normB += b * b
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom === 0 ? 0 : dot / denom
}

function getFileExtension(name = '') {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx).toLowerCase() : ''
}

/**
 * Extracts text from an uploaded multer memory file (.pdf, .txt, .md, .csv, .json, etc.).
 */
export async function extractTextFromUploadedFile(file) {
  if (!file || !file.buffer) {
    throw new Error('No file received.')
  }

  const ext = getFileExtension(file.originalname)
  const mime = String(file.mimetype || '').toLowerCase()

  if (ext === '.pdf' || mime === 'application/pdf') {
    const uint8 = new Uint8Array(file.buffer)
    const result = await extractPdfText(uint8, { mergePages: true })
    const text = Array.isArray(result.text) ? result.text.join('\n\n') : String(result.text || '')
    const cleaned = normalizeText(text)
    if (!cleaned) {
      throw new Error('Could not extract selectable text from this PDF (it may be scanned/image-only).')
    }
    return cleaned
  }

  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
    const decoded = file.buffer.toString('utf8')
    // Guard against accidentally uploaded binary files
    if (decoded.includes('\u0000')) {
      throw new Error('This file appears to be binary and cannot be indexed as text.')
    }
    const cleaned = normalizeText(decoded)
    if (!cleaned) {
      throw new Error('The uploaded file is empty.')
    }
    return cleaned
  }

  throw new Error('Unsupported file format. Upload .pdf, .txt, .md, .csv, .json, or .yaml files.')
}

/**
 * Extracts readable text from Ateve fetch response payloads (handles varying response shapes).
 */
export function extractTextFromFetchResponse(response) {
  if (typeof response === 'string') return normalizeText(response)
  if (!response || typeof response !== 'object') return ''

  const candidates = [
    response.markdown,
    response.content,
    response.text,
    response.body,
    response.data?.markdown,
    response.data?.content,
    response.data?.text,
    response.result?.content,
    response.result?.text,
  ]

  for (const item of candidates) {
    if (typeof item === 'string' && item.trim()) {
      return normalizeText(item)
    }
  }

  return normalizeText(JSON.stringify(response, null, 2))
}

/**
 * Chunks, embeds, and stores a document + its vector chunks in MongoDB for a user.
 */
export async function ingestDocument({
  userId,
  title,
  text,
  sourceType = 'text',
  fileName = '',
  mimeType = '',
  sourceUrl = '',
}) {
  const cleaned = normalizeText(text)
  if (cleaned.length < 20) {
    throw new Error('Content is too short to index (minimum 20 characters).')
  }
  if (cleaned.length > MAX_DOC_CHARS) {
    throw new Error(`Content exceeds the ${MAX_DOC_CHARS.toLocaleString()} character limit per document.`)
  }

  const chunks = chunkText(cleaned)
  if (chunks.length === 0) {
    throw new Error('No indexable text chunks could be created from this source.')
  }

  const vectors = await embedDocuments(chunks)
  if (vectors.length !== chunks.length) {
    throw new Error('Embedding count mismatch while indexing document.')
  }

  const doc = await KnowledgeDoc.create({
    userId,
    title: String(title || fileName || sourceUrl || 'Untitled Source').trim().slice(0, 160),
    sourceType,
    fileName: String(fileName || '').slice(0, 200),
    mimeType: String(mimeType || '').slice(0, 120),
    sourceUrl: String(sourceUrl || '').slice(0, 1000),
    charCount: cleaned.length,
    chunkCount: chunks.length,
    embeddingModel: EMBEDDING_MODEL,
  })

  try {
    const chunkDocs = chunks.map((content, idx) => ({
      userId,
      documentId: doc._id,
      chunkIndex: idx,
      content,
      embedding: vectors[idx],
    }))
    await KnowledgeChunk.insertMany(chunkDocs, { ordered: true })
  } catch (err) {
    await KnowledgeDoc.deleteOne({ _id: doc._id })
    throw err
  }

  return doc.toSafeJSON()
}

/**
 * Retrieves top-K semantically similar chunks from the signed-in user's MongoDB Knowledge Base.
 * Returns [] immediately (with zero embedding API calls) if the user has no indexed documents.
 */
export async function retrieveRelevantChunks({
  userId,
  query,
  topK = 4,
  minScore = 0.42,
}) {
  const cleanQuery = normalizeText(query)
  if (!cleanQuery) return []

  const hasDocs = await KnowledgeDoc.exists({ userId })
  if (!hasDocs) return []

  const queryVector = await embedQuery(cleanQuery)

  const [docs, chunks] = await Promise.all([
    KnowledgeDoc.find({ userId })
      .select('_id title sourceType sourceUrl fileName')
      .lean(),
    KnowledgeChunk.find({ userId })
      .select('documentId chunkIndex content +embedding')
      .lean(),
  ])

  if (chunks.length === 0) return []

  const docMap = new Map(docs.map((d) => [d._id.toString(), d]))

  const scored = []
  for (const chunk of chunks) {
    const doc = docMap.get(chunk.documentId.toString())
    if (!doc) continue

    const score = cosineSimilarity(queryVector, chunk.embedding)
    if (score >= minScore) {
      scored.push({
        chunkId: chunk._id.toString(),
        documentId: doc._id.toString(),
        title: doc.title,
        sourceType: doc.sourceType,
        sourceUrl: doc.sourceUrl || '',
        fileName: doc.fileName || '',
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        score: Number(score.toFixed(4)),
      })
    }
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, topK)
}

/**
 * Formats retrieved chunks into a grounded system instruction for the LangGraph agent.
 */
export function buildRagSystemPrompt(chunks) {
  const contextBlocks = chunks
    .map(
      (c, i) =>
        `[Source ${i + 1}: ${c.title}${c.sourceUrl ? ` (${c.sourceUrl})` : ''} | Relevance: ${Math.round(
          c.score * 100
        )}%]\n${c.content}`
    )
    .join('\n\n---\n\n')

  return [
    'You are a helpful AI Research Assistant with access to both the user\'s private Knowledge Base (provided below) and web search tools.',
    'Use the retrieved Knowledge Base excerpts whenever they are relevant to answering the user\'s question, and cite them naturally like [Source 1] or by document title.',
    'If the Knowledge Base excerpts do not fully answer the question or the user asks for live/latest web information, you may use your web_search and fetch_url tools to supplement them.',
    'Never fabricate facts that are not supported by the excerpts or tool results.',
    '',
    'RETRIEVED KNOWLEDGE BASE EXCERPTS:',
    contextBlocks,
  ].join('\n')
}
