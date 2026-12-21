import express from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Session from '../models/Session.js'
import {
  REFRESH_COOKIE_NAME,
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  getTokenExpiryIso,
  hashToken,
  safeHashEqual,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../auth/jwt.js'
import { requireAuth } from '../auth/middleware.js'
import { authLimiter } from '../middleware/rateLimiter.js'

const router = express.Router()

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const BCRYPT_ROUNDS = 10

function getRequestUserAgent(req) {
  const ua = req.headers?.['user-agent']
  return typeof ua === 'string' && ua.trim() ? ua.trim().slice(0, 220) : 'Unknown device'
}

function getRefreshTokenFromRequest(req) {
  const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME]
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim()
  }
  const bodyToken = req.body?.refreshToken
  if (typeof bodyToken === 'string' && bodyToken.trim()) {
    return bodyToken.trim()
  }
  return null
}

async function createSessionForUser({ user, req }) {
  const sessionId = new mongoose.Types.ObjectId()
  const safeUser = user.toSafeJSON()
  const refreshToken = signRefreshToken({ userId: safeUser.id, sessionId: sessionId.toString() })
  const accessToken = signAccessToken({ user: safeUser, sessionId: sessionId.toString() })
  const expiresAt = new Date(getTokenExpiryIso(refreshToken))

  const session = await Session.create({
    _id: sessionId,
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    userAgent: getRequestUserAgent(req),
    lastUsedAt: new Date(),
    expiresAt,
    revokedAt: null,
  })

  return { session, safeUser, accessToken, refreshToken }
}

// POST /auth/register
router.post('/register', authLimiter, async (req, res) => {
  try {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (rawName.length < 2 || rawName.length > 60) {
      return res.status(400).json({ error: 'Name must be between 2 and 60 characters.' })
    }
    if (!EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' })
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' })
    }

    const existing = await User.findOne({ email: rawEmail }).lean()
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' })
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
    const user = await User.create({
      name: rawName,
      email: rawEmail,
      passwordHash,
    })

    const { session, safeUser, accessToken, refreshToken } = await createSessionForUser({
      user,
      req,
    })

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions())
    return res.status(201).json({
      accessToken,
      user: safeUser,
      session: session.toSafeJSON(session._id),
    })
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' })
    }
    console.error('[auth] register error:', error)
    return res.status(500).json({ error: 'Unable to create account right now.' })
  }
})

// POST /auth/login
router.post('/login', authLimiter, async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (!EMAIL_REGEX.test(rawEmail) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' })
    }

    const user = await User.findOne({ email: rawEmail })
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' })
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash)
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password.' })
    }

    const { session, safeUser, accessToken, refreshToken } = await createSessionForUser({
      user,
      req,
    })

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions())
    return res.json({
      accessToken,
      user: safeUser,
      session: session.toSafeJSON(session._id),
    })
  } catch (error) {
    console.error('[auth] login error:', error)
    return res.status(500).json({ error: 'Unable to sign in right now.' })
  }
})

// POST /auth/refresh (rotates refresh token + returns fresh access token)
router.post('/refresh', async (req, res) => {
  try {
    const incomingToken = getRefreshTokenFromRequest(req)
    if (!incomingToken) {
      return res.status(401).json({
        error: 'No active session found.',
        code: 'REFRESH_MISSING',
      })
    }

    let payload
    try {
      payload = verifyRefreshToken(incomingToken)
    } catch {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
      return res.status(401).json({
        error: 'Session expired. Please sign in again.',
        code: 'REFRESH_INVALID',
      })
    }

    if (!mongoose.isValidObjectId(payload.sid) || !mongoose.isValidObjectId(payload.sub)) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
      return res.status(401).json({
        error: 'Invalid session.',
        code: 'SESSION_INVALID',
      })
    }

    const session = await Session.findOne({
      _id: payload.sid,
      userId: payload.sub,
      revokedAt: null,
    })

    if (!session) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
      return res.status(401).json({
        error: 'Session expired or revoked. Please sign in again.',
        code: 'SESSION_INVALID',
      })
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      session.revokedAt = new Date()
      await session.save()
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
      return res.status(401).json({
        error: 'Session expired. Please sign in again.',
        code: 'SESSION_EXPIRED',
      })
    }

    // Token reuse / mismatch check -> revoke session defensively
    const incomingHash = hashToken(incomingToken)
    if (!safeHashEqual(session.tokenHash, incomingHash)) {
      session.revokedAt = new Date()
      await session.save()
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
      return res.status(401).json({
        error: 'Session security check failed. Please sign in again.',
        code: 'SESSION_INVALID',
      })
    }

    const user = await User.findById(payload.sub).select('-passwordHash')
    if (!user) {
      session.revokedAt = new Date()
      await session.save()
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
      return res.status(401).json({
        error: 'Account not found.',
        code: 'USER_NOT_FOUND',
      })
    }

    const safeUser = user.toSafeJSON()
    const newRefreshToken = signRefreshToken({
      userId: safeUser.id,
      sessionId: session._id.toString(),
    })
    const newAccessToken = signAccessToken({
      user: safeUser,
      sessionId: session._id.toString(),
    })

    session.tokenHash = hashToken(newRefreshToken)
    session.lastUsedAt = new Date()
    session.expiresAt = new Date(getTokenExpiryIso(newRefreshToken))
    session.userAgent = getRequestUserAgent(req)
    await session.save()

    res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, getRefreshCookieOptions())
    return res.json({
      accessToken: newAccessToken,
      user: safeUser,
      session: session.toSafeJSON(session._id),
    })
  } catch (error) {
    console.error('[auth] refresh error:', error)
    return res.status(500).json({ error: 'Could not refresh session.' })
  }
})

// POST /auth/logout
router.post('/logout', async (req, res) => {
  try {
    const incomingToken = getRefreshTokenFromRequest(req)
    if (incomingToken) {
      try {
        const payload = verifyRefreshToken(incomingToken)
        if (mongoose.isValidObjectId(payload.sid) && mongoose.isValidObjectId(payload.sub)) {
          await Session.updateOne(
            { _id: payload.sid, userId: payload.sub, revokedAt: null },
            { $set: { revokedAt: new Date() } }
          )
        }
      } catch {
        // Ignore invalid/expired cookie and still clear it
      }
    }

    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
    return res.json({ message: 'Signed out successfully.' })
  } catch (error) {
    console.error('[auth] logout error:', error)
    return res.status(500).json({ error: 'Unable to sign out.' })
  }
})

// POST /auth/logout-all
router.post('/logout-all', requireAuth, async (req, res) => {
  try {
    await Session.updateMany(
      { userId: req.auth.user.id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    )

    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
    return res.json({ message: 'Signed out from all devices.' })
  } catch (error) {
    console.error('[auth] logout-all error:', error)
    return res.status(500).json({ error: 'Unable to revoke all sessions.' })
  }
})

// GET /auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    user: req.auth.user,
    currentSessionId: req.auth.sessionId,
  })
})

// GET /auth/sessions
router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const sessions = await Session.find({
      userId: req.auth.user.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ lastUsedAt: -1 })

    return res.json({
      sessions: sessions.map((s) => s.toSafeJSON(req.auth.sessionId)),
    })
  } catch (error) {
    console.error('[auth] sessions error:', error)
    return res.status(500).json({ error: 'Unable to fetch active sessions.' })
  }
})

// DELETE /auth/sessions/:sessionId
router.delete('/sessions/:sessionId', requireAuth, async (req, res) => {
  try {
    const { sessionId } = req.params
    if (!mongoose.isValidObjectId(sessionId)) {
      return res.status(404).json({ error: 'Session not found.' })
    }

    const session = await Session.findOneAndUpdate(
      { _id: sessionId, userId: req.auth.user.id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { new: true }
    )

    if (!session) {
      return res.status(404).json({ error: 'Session not found.' })
    }

    const revokedCurrent = session._id.toString() === req.auth.sessionId
    if (revokedCurrent) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions())
    }

    return res.json({
      message: 'Session revoked.',
      revokedCurrent,
    })
  } catch (error) {
    console.error('[auth] delete session error:', error)
    return res.status(500).json({ error: 'Unable to revoke session.' })
  }
})

export default router
