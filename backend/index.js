import express from 'express'
import dotenv from 'dotenv'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { connectDB, isDbConnected } from './config/db.js'
import { connectRedis, getRedisStatus } from './config/redis.js'
import { globalLimiter } from './middleware/rateLimiter.js'
import authRoutes from './routes/authRoutes.js'
import chatRoutes from './routes/chatRoutes.js'
import ragRoutes from './routes/ragRoutes.js'
import trendingRoutes from './routes/trendingRoutes.js'

dotenv.config()

const port = process.env.PORT || 5000
const app = express()

app.set('trust proxy', 1)

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`))
    },
    credentials: true,
    exposedHeaders: [
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'Retry-After',
      'X-RateLimit-Store',
      'X-Cache',
      'X-Cache-Store',
    ],
  })
)

app.use(express.json())
app.use(cookieParser())
app.use(globalLimiter)

app.get('/', (req, res) => {
  const redisStatus = getRedisStatus()
  res.json({
    message: 'healthy',
    database: isDbConnected() ? 'connected' : 'disconnected',
    redis: redisStatus.connected ? 'connected' : 'memory-fallback',
    cacheStore: redisStatus.mode,
  })
})

app.use('/auth', authRoutes)
app.use('/rag', ragRoutes)
app.use('/trending', trendingRoutes)
app.use('/', chatRoutes)

async function startServer() {
  try {
    await connectDB()
    await connectRedis() // Non-fatal: falls back to in-memory store if REDIS_URL is absent/offline
    app.listen(port, () => {
      console.log('server started at', port)
    })
  } catch (error) {
    console.error('[boot] Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }
}

startServer()
