import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { prisma } from './lib/prisma.js'
import { errorHandler, notFoundHandler } from './middleware/errors.js'
import { characterRoutes } from './routes/characters.js'
import { roomRoutes } from './routes/rooms.js'
import { userRoutes } from './routes/users.js'
import { notificationRoutes } from './routes/notifications.js'
import { modelRoutes } from './routes/models.js'

export const app = express()
const allowedOrigins = new Set([
  env.FRONTEND_URL,
  ...(env.NODE_ENV === 'development' ? ['http://127.0.0.1:5173'] : []),
])

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) callback(null, true)
    else callback(new Error('Nguồn truy cập không được CORS cho phép.'))
  },
  credentials: true,
}))
app.use(express.json({ limit: '1mb' }))

app.get('/health', async (_request, response) => {
  await prisma.$queryRaw`SELECT 1`
  response.json({ status: 'ok', service: 'hoi-ai-api', database: 'connected' })
})

app.get('/api/bootstrap', async (_request, response) => {
  const user = await prisma.user.findFirst({
    orderBy: { createdAt: 'asc' },
    select: { id: true, email: true, displayName: true, avatarUrl: true, locale: true, timezone: true },
  })
  response.json({ data: { user } })
})

app.use('/api/users', userRoutes)
app.use('/api/models', modelRoutes)
app.use('/api/characters', characterRoutes)
app.use('/api/rooms', roomRoutes)
app.use('/api/notifications', notificationRoutes)

app.use(notFoundHandler)
app.use(errorHandler)
