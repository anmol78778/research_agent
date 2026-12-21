import mongoose from 'mongoose'

const sourceRefSchema = new mongoose.Schema(
  {
    documentId: { type: String, default: '' },
    title: { type: String, default: '' },
    sourceType: { type: String, default: 'text' },
    sourceUrl: { type: String, default: '' },
    snippet: { type: String, default: '' },
    score: { type: Number, default: 0 },
  },
  { _id: false }
)

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant', 'error'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    sources: {
      type: [sourceRefSchema],
      default: [],
    },
    cached: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
)

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: 'New research',
    },
    messages: {
      type: [messageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
)

conversationSchema.index({ userId: 1, updatedAt: -1 })

export function formatMessageDoc(msg) {
  return {
    id: msg._id.toString(),
    role: msg.role,
    content: msg.content,
    sources: Array.isArray(msg.sources) ? msg.sources : [],
    cached: Boolean(msg.cached),
    createdAt: msg.createdAt?.toISOString?.() ?? new Date().toISOString(),
  }
}

export function formatConversationSummary(conv) {
  const messages = Array.isArray(conv.messages) ? conv.messages : []
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null
  return {
    id: conv._id.toString(),
    title: conv.title,
    createdAt: conv.createdAt?.toISOString?.() ?? new Date().toISOString(),
    updatedAt: conv.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    messageCount: messages.length,
    lastMessagePreview: lastMsg ? String(lastMsg.content).slice(0, 120) : '',
  }
}

export function formatConversationFull(conv) {
  return {
    ...formatConversationSummary(conv),
    messages: (conv.messages || []).map(formatMessageDoc),
  }
}

const Conversation = mongoose.model('Conversation', conversationSchema)
export default Conversation
