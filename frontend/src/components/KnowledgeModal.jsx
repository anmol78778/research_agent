import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Database,
  Upload,
  FileText,
  Globe,
  Trash2,
  Loader2,
  Search,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Plus,
} from 'lucide-react'
import {
  addRagText,
  addRagUrl,
  deleteRagDocument,
  fetchRagDocumentChunks,
  searchRagChunks,
  uploadRagFile,
} from '../api/ragApi'
import { formatRelativeTime } from '../utils/storage'

function SourceIcon({ type, className = 'h-4 w-4' }) {
  if (type === 'url') return <Globe className={className} />
  if (type === 'file') return <Upload className={className} />
  return <FileText className={className} />
}

export default function KnowledgeModal({
  isOpen,
  onClose,
  documents,
  totalChunks,
  embeddingModel,
  isLoadingDocs,
  onRefreshDocs,
}) {
  const [activeTab, setActiveTab] = useState('docs')
  const [addMode, setAddMode] = useState('file')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Add source form states
  const [selectedFile, setSelectedFile] = useState(null)
  const [fileTitle, setFileTitle] = useState('')
  const [noteTitle, setNoteTitle] = useState('')
  const [noteContent, setNoteContent] = useState('')
  const [urlValue, setUrlValue] = useState('')
  const [urlTitle, setUrlTitle] = useState('')
  const [isIndexing, setIsIndexing] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  // Document chunk preview & deletion
  const [deletingId, setDeletingId] = useState(null)
  const [expandedDocId, setExpandedDocId] = useState(null)
  const [chunksByDoc, setChunksByDoc] = useState({})
  const [loadingChunksId, setLoadingChunksId] = useState(null)

  // Retrieval test state
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState(null)
  const [isSearching, setIsSearching] = useState(false)

  const fileInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    setError('')
    setSuccess('')
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  const resetFeedback = () => {
    setError('')
    setSuccess('')
  }

  const handleTogglePreview = async (docId) => {
    if (expandedDocId === docId) {
      setExpandedDocId(null)
      return
    }
    setExpandedDocId(docId)
    if (chunksByDoc[docId]) return

    setLoadingChunksId(docId)
    try {
      const list = await fetchRagDocumentChunks(docId)
      setChunksByDoc((prev) => ({ ...prev, [docId]: list }))
    } catch (err) {
      setError(err.message || 'Unable to load chunks.')
    } finally {
      setLoadingChunksId(null)
    }
  }

  const handleDelete = async (docId) => {
    setDeletingId(docId)
    resetFeedback()
    try {
      await deleteRagDocument(docId)
      setSuccess('Document removed from your Knowledge Base.')
      if (expandedDocId === docId) setExpandedDocId(null)
      setChunksByDoc((prev) => {
        const next = { ...prev }
        delete next[docId]
        return next
      })
      await onRefreshDocs()
    } catch (err) {
      setError(err.message || 'Unable to delete document.')
    } finally {
      setDeletingId(null)
    }
  }

  const handleIndexSubmit = async (e) => {
    e.preventDefault()
    resetFeedback()
    setIsIndexing(true)

    try {
      let created = null
      if (addMode === 'file') {
        if (!selectedFile) throw new Error('Please choose a file (.pdf, .txt, .md, .csv, .json).')
        created = await uploadRagFile({ file: selectedFile, title: fileTitle.trim() })
        setSelectedFile(null)
        setFileTitle('')
        if (fileInputRef.current) fileInputRef.current.value = ''
      } else if (addMode === 'text') {
        if (!noteTitle.trim()) throw new Error('Please enter a title for your note.')
        if (noteContent.trim().length < 20) throw new Error('Please enter at least 20 characters.')
        created = await addRagText({ title: noteTitle.trim(), content: noteContent })
        setNoteTitle('')
        setNoteContent('')
      } else {
        if (!urlValue.trim()) throw new Error('Please enter a valid http(s) URL.')
        created = await addRagUrl({ url: urlValue.trim(), title: urlTitle.trim() })
        setUrlValue('')
        setUrlTitle('')
      }

      await onRefreshDocs()
      setSuccess(
        `Indexed "${created.title}" into ${created.chunkCount} searchable chunk${
          created.chunkCount === 1 ? '' : 's'
        }.`
      )
      setActiveTab('docs')
    } catch (err) {
      setError(err.message || 'Failed to index source.')
    } finally {
      setIsIndexing(false)
    }
  }

  const handleSearch = async (e) => {
    e.preventDefault()
    resetFeedback()
    const q = searchQuery.trim()
    if (!q) return

    setIsSearching(true)
    try {
      const results = await searchRagChunks({ query: q, topK: 5 })
      setSearchResults(results)
    } catch (err) {
      setError(err.message || 'Semantic search failed.')
    } finally {
      setIsSearching(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    const dropped = e.dataTransfer?.files?.[0]
    if (dropped) {
      setSelectedFile(dropped)
      if (!fileTitle) setFileTitle(dropped.name)
      resetFeedback()
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kb-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Database className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 id="kb-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
                    Knowledge Base (RAG)
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {documents.length} source{documents.length === 1 ? '' : 's'} · {totalChunks} chunks ·{' '}
                    <span className="font-mono">{embeddingModel || 'gemini-embedding-001'}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 pt-3">
              <div className="flex gap-1">
                {[
                  { id: 'docs', label: `Sources (${documents.length})`, icon: FileText },
                  { id: 'add', label: 'Add Source', icon: Plus },
                  { id: 'search', label: 'Test Retrieval', icon: Search },
                ].map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id)
                        resetFeedback()
                      }}
                      className={`relative flex items-center gap-1.5 px-3 pb-2.5 pt-1 text-xs font-medium transition-colors ${
                        active
                          ? 'text-[var(--accent-text)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                      {active && (
                        <motion.span
                          layoutId="rag-tab-underline"
                          className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--accent)]"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Feedback Banner */}
            <AnimatePresence initial={false}>
              {(error || success) && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="shrink-0 overflow-hidden px-5 pt-3"
                >
                  {error && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}
                  {!error && success && (
                    <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{success}</span>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body */}
            <div className="custom-scrollbar flex-1 overflow-y-auto px-5 py-4">
              {activeTab === 'docs' && (
                <div>
                  {isLoadingDocs ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
                      Loading indexed sources…
                    </div>
                  ) : documents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
                      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        <Sparkles className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        No knowledge sources yet
                      </p>
                      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
                        Upload PDFs, text notes, or import web pages so the agent can ground answers
                        in your own private research with citations.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('add')}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 dark:text-[#081211]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add your first source
                      </button>
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {documents.map((doc) => {
                        const expanded = expandedDocId === doc.id
                        const docChunks = chunksByDoc[doc.id] || []
                        return (
                          <li
                            key={doc.id}
                            className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/60"
                          >
                            <div className="flex items-center gap-3 p-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-text)]">
                                <SourceIcon type={doc.sourceType} />
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                  {doc.title}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  <span className="capitalize">{doc.sourceType}</span> ·{' '}
                                  {doc.chunkCount} chunk{doc.chunkCount === 1 ? '' : 's'} ·{' '}
                                  {doc.charCount.toLocaleString()} chars ·{' '}
                                  {formatRelativeTime(doc.createdAt)}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleTogglePreview(doc.id)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                                title="Preview chunks"
                              >
                                <span className="hidden sm:inline">Chunks</span>
                                {expanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDelete(doc.id)}
                                disabled={deletingId === doc.id}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-50"
                                title="Delete source"
                              >
                                {deletingId === doc.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>

                            {expanded && (
                              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3 py-3">
                                {loadingChunksId === doc.id ? (
                                  <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    Loading chunks…
                                  </div>
                                ) : (
                                  <div className="custom-scrollbar max-h-52 space-y-2 overflow-y-auto pr-1">
                                    {docChunks.map((chunk) => (
                                      <div
                                        key={chunk.id}
                                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5"
                                      >
                                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                                          Chunk #{chunk.chunkIndex + 1}
                                        </p>
                                        <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--text-secondary)]">
                                          {chunk.content}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === 'add' && (
                <form onSubmit={handleIndexSubmit} className="space-y-4">
                  {/* Source Type Switcher */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'file', label: 'Upload File', icon: Upload },
                      { id: 'text', label: 'Paste Text', icon: FileText },
                      { id: 'url', label: 'Import URL', icon: Globe },
                    ].map(({ id, label, icon: Icon }) => {
                      const active = addMode === id
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setAddMode(id)
                            resetFeedback()
                          }}
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{label}</span>
                        </button>
                      )
                    })}
                  </div>

                  {addMode === 'file' && (
                    <div className="space-y-3">
                      <div
                        onDragOver={(e) => {
                          e.preventDefault()
                          setIsDragging(true)
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                          isDragging
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-app)]/50 hover:border-[var(--accent)]/60'
                        }`}
                      >
                        <Upload className="mb-2.5 h-6 w-6 text-[var(--accent-text)]" />
                        {selectedFile ? (
                          <>
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              {selectedFile.name}
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              {(selectedFile.size / 1024).toFixed(1)} KB · Click to change
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-xs font-medium text-[var(--text-primary)]">
                              Drop a file here or click to browse
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              Supports .pdf, .txt, .md, .csv, .json, .yaml (up to 10 MB)
                            </p>
                          </>
                        )}
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,.txt,.md,.markdown,.csv,.json,.log,.yaml,.yml"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) {
                              setSelectedFile(f)
                              if (!fileTitle) setFileTitle(f.name)
                              resetFeedback()
                            }
                          }}
                          className="hidden"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                          Title (optional)
                        </label>
                        <input
                          type="text"
                          value={fileTitle}
                          onChange={(e) => setFileTitle(e.target.value)}
                          placeholder="e.g., Q4 Research Paper"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {addMode === 'text' && (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                          Title
                        </label>
                        <input
                          type="text"
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          placeholder="e.g., Product Architecture Notes"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                          Content
                        </label>
                        <textarea
                          rows={7}
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                          placeholder="Paste articles, documentation, meeting notes, or research excerpts…"
                          className="custom-scrollbar w-full resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {addMode === 'url' && (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                          Web URL
                        </label>
                        <input
                          type="url"
                          value={urlValue}
                          onChange={(e) => setUrlValue(e.target.value)}
                          placeholder="https://example.com/article"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Extracts page content using your existing Ateve fetch integration.
                        </p>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                          Custom title (optional)
                        </label>
                        <input
                          type="text"
                          value={urlTitle}
                          onChange={(e) => setUrlTitle(e.target.value)}
                          placeholder="Leave blank to auto-detect"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isIndexing}
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 dark:text-[#081211]"
                    >
                      {isIndexing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Chunking &amp; embedding…</span>
                        </>
                      ) : (
                        <>
                          <Database className="h-3.5 w-3.5" />
                          <span>Index into Knowledge Base</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'search' && (
                <div className="space-y-4">
                  <form onSubmit={handleSearch} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Ask a semantic query to inspect matching chunks…"
                        className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]/60 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSearching || !searchQuery.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 dark:text-[#081211]"
                    >
                      {isSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Search'}
                    </button>
                  </form>

                  {searchResults === null ? (
                    <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                      Run a query above to verify which document chunks match semantically.
                    </p>
                  ) : searchResults.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                      No matching chunks found above threshold. Try another query or add more sources.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {searchResults.map((hit) => (
                        <li
                          key={hit.chunkId}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/70 p-3"
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <SourceIcon
                                type={hit.sourceType}
                                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
                              />
                              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {hit.title}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                              {Math.round(hit.score * 100)}% match
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                            {hit.content}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
