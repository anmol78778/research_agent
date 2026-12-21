import mongoose from 'mongoose'

const knowledgeDocSchema = new mongoose.Schema(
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
      maxlength: 160,
    },
    sourceType: {
      type: String,
      enum: ['text', 'file', 'url'],
      required: true,
      default: 'text',
    },
    fileName: {
      type: String,
      default: '',
      maxlength: 200,
    },
    mimeType: {
      type: String,
      default: '',
      maxlength: 120,
    },
    sourceUrl: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    charCount: {
      type: Number,
      default: 0,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
    embeddingModel: {
      type: String,
      default: 'gemini-embedding-001',
    },
  },
  {
    timestamps: true,
  }
)

knowledgeDocSchema.index({ userId: 1, createdAt: -1 })

knowledgeDocSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    title: this.title,
    sourceType: this.sourceType,
    fileName: this.fileName || '',
    mimeType: this.mimeType || '',
    sourceUrl: this.sourceUrl || '',
    charCount: this.charCount || 0,
    chunkCount: this.chunkCount || 0,
    embeddingModel: this.embeddingModel || 'gemini-embedding-001',
    createdAt: this.createdAt?.toISOString?.() ?? new Date().toISOString(),
    updatedAt: this.updatedAt?.toISOString?.() ?? new Date().toISOString(),
  }
}

const KnowledgeDoc = mongoose.model('KnowledgeDoc', knowledgeDocSchema)
export default KnowledgeDoc
