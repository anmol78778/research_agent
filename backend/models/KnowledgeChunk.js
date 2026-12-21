import mongoose from 'mongoose'

const knowledgeChunkSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'KnowledgeDoc',
      required: true,
      index: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
      select: false,
    },
  },
  {
    timestamps: true,
  }
)

knowledgeChunkSchema.index({ userId: 1, documentId: 1, chunkIndex: 1 })

const KnowledgeChunk = mongoose.model('KnowledgeChunk', knowledgeChunkSchema)
export default KnowledgeChunk
