import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'

dotenv.config()

export const REFRESH_COOKIE_NAME = 'ra_refresh'
export const ACCESS_TOKEN_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m'
export const REFRESH_TOKEN_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d'

function resolveSecret(envKey, fallbackSeed) {
  const value = process.env[envKey]?.trim()
  if (value && value.length >= 16) return value

  // Dev-only ephemeral secret warning so server still boots cleanly
  console.warn(
    `[auth] Warning: ${envKey} is missing or too short in backend/.env. Using generated fallback secret for this process.`
  )
  return crypto.createHash('sha256').update(`${fallbackSeed}:${process.cwd()}`).digest('hex')
}

const ACCESS_SECRET = resolveSecret('JWT_SECRET', 'ra-access-dev-secret')
const REFRESH_SECRET = resolveSecret('JWT_REFRESH_SECRET', 'ra-refresh-dev-secret')

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex')
}

export function safeHashEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a, 'hex')
  const bufB = Buffer.from(b, 'hex')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function signAccessToken({ user, sessionId }) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      sid: sessionId,
      type: 'access',
    },
    ACCESS_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
  )
}

export function signRefreshToken({ userId, sessionId }) {
  return jwt.sign(
    {
      sub: userId,
      sid: sessionId,
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
  )
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, ACCESS_SECRET)
  if (!payload || payload.type !== 'access' || !payload.sub || !payload.sid) {
    throw new Error('Invalid access token payload')
  }
  return payload
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, REFRESH_SECRET)
  if (!payload || payload.type !== 'refresh' || !payload.sub || !payload.sid) {
    throw new Error('Invalid refresh token payload')
  }
  return payload
}

export function getTokenExpiryIso(token) {
  const decoded = jwt.decode(token)
  if (decoded && typeof decoded === 'object' && typeof decoded.exp === 'number') {
    return new Date(decoded.exp * 1000).toISOString()
  }
  return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
}

export function getRefreshCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production'
  const maxAgeMs = 7 * 24 * 60 * 60 * 1000
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeMs,
  }
}

export function getClearRefreshCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  }
}

export function sanitizeUser(user) {
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  }
}

export function sanitizeSession(session, currentSessionId) {
  return {
    id: session.id,
    userAgent: session.userAgent || 'Unknown device',
    createdAt: session.createdAt,
    lastUsedAt: session.lastUsedAt,
    expiresAt: session.expiresAt,
    isCurrent: session.id === currentSessionId,
  }
}
