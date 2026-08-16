import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'

const router = Router()

router.get('/', async (request, response) => {
  const userId = z.string().uuid().parse(request.query.userId)
  const unreadOnly = request.query.unreadOnly === 'true'
  const notifications = await prisma.notification.findMany({
    where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 30,
  })
  response.json({ data: notifications })
})

router.patch('/:notificationId/read', async (request, response) => {
  const notificationId = z.string().uuid().parse(request.params.notificationId)
  const notification = await prisma.notification.update({
    where: { id: notificationId },
    data: { readAt: new Date() },
  })
  response.json({ data: notification })
})

export const notificationRoutes = router
