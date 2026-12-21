import express from 'express'
import dotenv from 'dotenv'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { connectDB, isDbConnected } from './config/db.js'
import authRoutes from './routes/authRoutes.js'
import chatRoutes from './routes/chatRoutes.js'
import ragRoutes from './routes/ragRoutes.js'

dotenv.config()

const port = process.env.PORT || 5000
const app = express()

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
  })
)

app.use(express.json())
app.use(cookieParser())

app.get('/', (req, res) => {
  res.json({
    message: 'healthy',
    database: isDbConnected() ? 'connected' : 'disconnected',
  })
})

app.use('/auth', authRoutes)
app.use('/rag', ragRoutes)
app.use('/', chatRoutes)

async function startServer() {
  try {
    await connectDB()
    app.listen(port, () => {
      console.log('server started at', port)
    })
  } catch (error) {
    console.error('[boot] Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }
}

startServer()
