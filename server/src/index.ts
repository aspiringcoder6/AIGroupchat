import { createServer } from 'node:http'
import { app } from './app.js'
import { env } from './config/env.js'
import { prisma } from './lib/prisma.js'
import { resumePendingRuns } from './services/orchestrator.js'

const server = createServer(app)

server.listen(env.PORT, () => {
  console.log(`Hội AI API đang chạy tại http://localhost:${env.PORT}`)
  void resumePendingRuns()
    .then((count) => count > 0 && console.log(`Đã tiếp tục ${count} lượt AI còn dang dở.`))
    .catch((error) => console.error('Không thể tiếp tục các lượt AI dang dở:', error))
})

async function shutdown(signal: string) {
  console.log(`\nNhận ${signal}, đang đóng máy chủ...`)
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })

  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
