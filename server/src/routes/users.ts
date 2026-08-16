import { Router } from 'express'
import { z } from 'zod'
import { decryptSecret, getSecretHint, encryptSecret } from '../lib/encryption.js'
import { prisma } from '../lib/prisma.js'
import { HttpError } from '../middleware/errors.js'
import { checkApiCredential } from '../services/credential-health.js'

const router = Router()

const settingsSchema = z.object({
  displayName: z.string().trim().min(2).max(100).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  locale: z.string().trim().min(2).max(16).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
})

const credentialSchema = z.object({
  apiKey: z.string().trim().min(10).max(1000),
  label: z.string().trim().max(100).optional(),
})

const credentialCheckSchema = z.object({
  activeProbe: z.boolean().optional().default(false),
})

router.get('/:userId', async (request, response) => {
  const userId = z.string().uuid().parse(request.params.userId)
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      avatarUrl: true,
      bio: true,
      locale: true,
      timezone: true,
      createdAt: true,
      apiCredentials: {
        where: { provider: { in: ['GROQ', 'GOOGLE'] } },
        select: { id: true, provider: true, label: true, keyHint: true, isActive: true, lastVerifiedAt: true },
      },
    },
  })
  if (!user) throw new HttpError(404, 'Không tìm thấy người dùng.')
  response.json({ data: user })
})

router.patch('/:userId', async (request, response) => {
  const userId = z.string().uuid().parse(request.params.userId)
  const input = settingsSchema.parse(request.body)
  const user = await prisma.user.update({ where: { id: userId }, data: input })
  response.json({ data: user })
})

router.put('/:userId/api-credentials/:provider', async (request, response) => {
  const userId = z.string().uuid().parse(request.params.userId)
  const provider = z.enum(['GROQ', 'GOOGLE']).parse(request.params.provider.toUpperCase())
  const input = credentialSchema.parse(request.body)

  const credential = await prisma.apiCredential.upsert({
    where: { userId_provider: { userId, provider } },
    create: {
      userId,
      provider,
      label: input.label,
      encryptedApiKey: encryptSecret(input.apiKey),
      keyHint: getSecretHint(input.apiKey),
    },
    update: {
      label: input.label,
      encryptedApiKey: encryptSecret(input.apiKey),
      keyHint: getSecretHint(input.apiKey),
      isActive: true,
      lastVerifiedAt: null,
    },
    select: { id: true, provider: true, label: true, keyHint: true, isActive: true, updatedAt: true },
  })
  response.json({ data: credential })
})

router.post('/:userId/api-credentials/:provider/check', async (request, response) => {
  const userId = z.string().uuid().parse(request.params.userId)
  const provider = z.enum(['GROQ', 'GOOGLE']).parse(request.params.provider.toUpperCase())
  const input = credentialCheckSchema.parse(request.body ?? {})
  const credential = await prisma.apiCredential.findUnique({
    where: { userId_provider: { userId, provider } },
    select: { id: true, encryptedApiKey: true, isActive: true },
  })

  if (!credential || !credential.isActive) {
    throw new HttpError(404, `Chưa có khóa ${provider === 'GROQ' ? 'Groq' : 'Google AI'} đang hoạt động.`)
  }

  const health = await checkApiCredential(provider, decryptSecret(credential.encryptedApiKey), input.activeProbe)

  if (health.valid === true) {
    await prisma.apiCredential.update({
      where: { id: credential.id },
      data: { lastVerifiedAt: new Date(health.checkedAt) },
    })
  }

  response.json({ data: health })
})

router.delete('/:userId/api-credentials/:provider', async (request, response) => {
  const userId = z.string().uuid().parse(request.params.userId)
  const provider = z.enum(['GROQ', 'GOOGLE']).parse(request.params.provider.toUpperCase())
  await prisma.apiCredential.delete({ where: { userId_provider: { userId, provider } } })
  response.status(204).send()
})

export const userRoutes = router
