import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai'
import dotenv from 'dotenv'

dotenv.config()

export const EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001'

let embeddingsClient = null

export function isEmbeddingsConfigured() {
  return Boolean(process.env.GOOGLE_API_KEY?.trim())
}

export function getEmbeddingsClient() {
  const apiKey = process.env.GOOGLE_API_KEY?.trim()
  if (!apiKey) {
    throw new Error('GOOGLE_API_KEY is missing in backend/.env. It is required for RAG embeddings.')
  }

  if (!embeddingsClient) {
    embeddingsClient = new GoogleGenerativeAIEmbeddings({
      apiKey,
      model: EMBEDDING_MODEL,
    })
  }
  return embeddingsClient
}

/**
 * Generates embeddings for an array of text chunks in safe batches.
 */
export async function embedDocuments(texts) {
  if (!Array.isArray(texts) || texts.length === 0) return []
  const client = getEmbeddingsClient()

  const BATCH_SIZE = 20
  const vectors = []

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE)
    const batchVectors = await client.embedDocuments(batch)
    vectors.push(...batchVectors)
  }

  return vectors
}

export async function embedQuery(text) {
  const client = getEmbeddingsClient()
  return client.embedQuery(text)
}
