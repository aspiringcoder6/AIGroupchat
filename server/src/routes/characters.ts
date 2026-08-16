import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { isCatalogModel, isModelProvider } from '../llm/model-catalog.js'
import { HttpError } from '../middleware/errors.js'

const router = Router()

const characterSchema = z.object({
  ownerId: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  initials: z.string().trim().min(1).max(4).optional(),
  role: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  systemPrompt: z.string().trim().min(20).max(20_000),
  greeting: z.string().trim().max(3000).optional(),
  avatarColor: z.string().trim().max(32).default('emerald'),
  provider: z.enum(['GROQ', 'GOOGLE']),
  model: z.string().trim().min(2).max(100),
  temperature: z.number().min(0).max(2).default(0.8),
  topP: z.number().min(0).max(1).default(1),
  maxOutputTokens: z.number().int().min(64).max(32_768).default(1200),
  visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']).default('PRIVATE'),
})

router.get('/', async (request, response) => {
  const ownerId = z.string().uuid().parse(request.query.ownerId)
  const characters = await prisma.character.findMany({
    where: { ownerId, isActive: true },
    orderBy: { updatedAt: 'desc' },
    include: { _count: { select: { rooms: true, messages: true } } },
  })
  response.json({ data: characters })
})

router.post('/', async (request, response) => {
  const input = characterSchema.parse(request.body)
  if (!isCatalogModel(input.provider, input.model)) {
    throw new HttpError(400, 'Model không nằm trong danh sách đang hỗ trợ của provider đã chọn.')
  }
  const initials = input.initials ?? input.name
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  const character = await prisma.character.create({
    data: { ...input, initials },
  })
  response.status(201).json({ data: character })
})

router.patch('/:characterId', async (request, response) => {
  const characterId = z.string().uuid().parse(request.params.characterId)
  const ownerId = z.string().uuid().parse(request.query.ownerId)
  const input = characterSchema.omit({ ownerId: true }).partial().parse(request.body)
  const existing = await prisma.character.findFirst({ where: { id: characterId, ownerId, isActive: true } })
  if (!existing) throw new HttpError(404, 'Không tìm thấy nhân vật đang hoạt động.')

  const targetProvider = input.provider ?? existing.provider
  const targetModel = input.model ?? existing.model
  const keepsLegacyModel = targetProvider === existing.provider && targetModel === existing.model
  if (!keepsLegacyModel && (!isModelProvider(targetProvider) || !isCatalogModel(targetProvider, targetModel))) {
    throw new HttpError(400, 'Model không nằm trong danh sách đang hỗ trợ của provider đã chọn.')
  }

  const initials = input.initials ?? (input.name
    ? input.name.split(/\s+/).slice(-2).map((part) => part[0]?.toUpperCase()).join('')
    : undefined)
  const character = await prisma.character.update({
    where: { id: characterId },
    data: { ...input, ...(initials ? { initials } : {}) },
  })
  response.json({ data: character })
})

router.delete('/:characterId', async (request, response) => {
  const characterId = z.string().uuid().parse(request.params.characterId)
  const ownerId = z.string().uuid().parse(request.query.ownerId)
  const character = await prisma.character.findFirst({
    where: { id: characterId, ownerId, isActive: true },
    select: { id: true },
  })
  if (!character) throw new HttpError(404, 'Không tìm thấy nhân vật đang hoạt động.')

  const finishedAt = new Date()
  await prisma.$transaction([
    prisma.roomCharacter.updateMany({
      where: { characterId },
      data: { isActive: false },
    }),
    prisma.aiRun.updateMany({
      where: { characterId, status: { in: ['QUEUED', 'RUNNING'] } },
      data: {
        status: 'CANCELLED',
        finishedAt,
        errorCode: 'CHARACTER_DEACTIVATED',
        errorMessage: 'Nhân vật đã được người dùng xóa khỏi danh sách hoạt động.',
      },
    }),
    prisma.character.update({
      where: { id: characterId },
      data: { isActive: false },
    }),
  ])

  response.status(204).send()
})

export const characterRoutes = router
