import { apiFetch } from './authApi'

async function parseError(res, fallback) {
  const contentType = res.headers.get('content-type') || ''
  try {
    if (contentType.includes('application/json')) {
      const data = await res.json()
      if (data?.error) return data.error
      if (data?.message) return data.message
    }
    const text = await res.text()
    if (text) return text.length > 220 ? `${text.slice(0, 220)}...` : text
  } catch {
    // ignore
  }
  return fallback
}

export async function fetchRagDocuments(signal) {
  const res = await apiFetch('/rag/documents', { method: 'GET', signal })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Unable to load knowledge base documents.'))
  }
  return res.json()
}

export async function addRagText({ title, content }) {
  const res = await apiFetch('/rag/documents/text', {
    method: 'POST',
    body: JSON.stringify({ title, content }),
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Unable to index text note.'))
  }
  const data = await res.json()
  return data.document
}

export async function addRagUrl({ url, title }) {
  const res = await apiFetch('/rag/documents/url', {
    method: 'POST',
    body: JSON.stringify({ url, ...(title ? { title } : {}) }),
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Unable to import and index URL.'))
  }
  const data = await res.json()
  return data.document
}

export async function uploadRagFile({ file, title }) {
  const formData = new FormData()
  formData.append('file', file)
  if (title) formData.append('title', title)

  const res = await apiFetch('/rag/documents/upload', {
    method: 'POST',
    body: formData,
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Unable to upload and index file.'))
  }
  const data = await res.json()
  return data.document
}

export async function fetchRagDocumentChunks(docId) {
  const res = await apiFetch(`/rag/documents/${encodeURIComponent(docId)}/chunks`, {
    method: 'GET',
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Unable to load document chunks.'))
  }
  const data = await res.json()
  return Array.isArray(data?.chunks) ? data.chunks : []
}

export async function deleteRagDocument(docId) {
  const res = await apiFetch(`/rag/documents/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Unable to delete document.'))
  }
  return res.json()
}

export async function searchRagChunks({ query, topK = 5 }) {
  const res = await apiFetch('/rag/search', {
    method: 'POST',
    body: JSON.stringify({ query, topK }),
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Semantic search failed.'))
  }
  const data = await res.json()
  return Array.isArray(data?.results) ? data.results : []
}
