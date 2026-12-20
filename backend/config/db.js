import mongoose from 'mongoose'

function hasDbNameInUri(uri) {
  // Match path segment after host (before optional ?query)
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/)
  return Boolean(match && match[1] && match[1].trim().length > 0)
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) {
    throw new Error('MONGODB_URI is missing in backend/.env')
  }

  const options = {}
  const explicitDbName = process.env.MONGODB_DB_NAME?.trim()
  if (explicitDbName) {
    options.dbName = explicitDbName
  } else if (!hasDbNameInUri(uri)) {
    options.dbName = 'researchagent'
  }

  mongoose.set('strictQuery', true)

  const conn = await mongoose.connect(uri, options)
  console.log(`[db] MongoDB connected: ${conn.connection.name}`)
  return conn
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1
}
