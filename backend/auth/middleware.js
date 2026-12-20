import mongoose from 'mongoose'
import User from '../models/User.js'
import Session from '../models/Session.js'
import { verifyAccessToken } from './jwt.js'

export function extractBearerToken(req) {
  const header = req.headers?.authorization
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim()
    if (token) return token
  }
  return null
}

/**
 * Express middleware that verifies:
 * 1. Valid, unexpired JWT access token signature & claims
 * 2. Matching MongoDB session exists, is not revoked, and is not expired
 * 3. User document still exists
 */
export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req)
    if (!token) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in.',
        code: 'AUTH_MISSING',
      })
    }

    let payload
    try {
      payload = verifyAccessToken(token)
    } catch (err) {
      const expired = err?.name === 'TokenExpiredError'
      return res.status(401).json({
        error: expired
          ? 'Session access token expired.'
          : 'Invalid authentication token.',
        code: expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
      })
    }

    if (!mongoose.isValidObjectId(payload.sid) || !mongoose.isValidObjectId(payload.sub)) {
      return res.status(401).json({
        error: 'Invalid session identifier.',
        code: 'TOKEN_INVALID',
      })
    }

    const session = await Session.findOne({
      _id: payload.sid,
      userId: payload.sub,
      revokedAt: null,
    })

    if (!session) {
      return res.status(401).json({
        error: 'Your session has been revoked. Please sign in again.',
        code: 'SESSION_REVOKED',
      })
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      return res.status(401).json({
        error: 'Your session has expired. Please sign in again.',
        code: 'SESSION_EXPIRED',
      })
    }

    const user = await User.findById(payload.sub).select('-passwordHash')
    if (!user) {
      return res.status(401).json({
        error: 'Account not found.',
        code: 'USER_NOT_FOUND',
      })
    }

    req.auth = {
      user: user.toSafeJSON(),
      sessionId: session._id.toString(),
    }
    return next()
  } catch (error) {
    console.error('[auth] requireAuth error:', error)
    return res.status(500).json({ error: 'Authentication verification failed.' })
  }
}
