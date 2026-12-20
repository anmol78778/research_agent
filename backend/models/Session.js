import mongoose from 'mongoose'

const sessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    userAgent: {
      type: String,
      default: 'Unknown device',
      maxlength: 220,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
)

// MongoDB automatically removes expired session documents
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

sessionSchema.methods.toSafeJSON = function toSafeJSON(currentSessionId) {
  const id = this._id.toString()
  return {
    id,
    userAgent: this.userAgent || 'Unknown device',
    createdAt: this.createdAt?.toISOString?.() ?? new Date().toISOString(),
    lastUsedAt: this.lastUsedAt?.toISOString?.() ?? new Date().toISOString(),
    expiresAt: this.expiresAt?.toISOString?.() ?? new Date().toISOString(),
    isCurrent: currentSessionId ? id === String(currentSessionId) : false,
  }
}

const Session = mongoose.model('Session', sessionSchema)
export default Session
