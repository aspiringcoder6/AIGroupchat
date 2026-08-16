import { Router } from 'express'
import { z } from 'zod'
import { HttpError } from '../middleware/errors.js'
import { prisma } from '../lib/prisma.js'
import { sanitizeModelReply } from '../llm/sanitize.js'
import { queueAgentReplies } from '../services/orchestrator.js'

const router = Router()

const createRoomSchema = z.object({
  ownerId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  sharedContext: z.string().trim().max(30_000).optional(),
  sharedRules: z.string().trim().max(30_000).optional(),
  sharedKnowledge: z.string().trim().max(30_000).optional(),
  characterIds: z.array(z.string().uuid()).min(1).max(12),
  orchestrationMode: z.enum(['MANUAL', 'NATURAL', 'ROUND_ROBIN', 'MODERATOR']).default('NATURAL'),
  allowAgentToAgent: z.boolean().default(true),
  maxAgentTurns: z.number().int().min(1).max(20).default(4),
})

const createMessageSchema = z.object({
  authorUserId: z.string().uuid(),
  content: z.string().trim().min(1).max(30_000),
  parentId: z.string().uuid().optional(),
})

const updateRoomSettingsSchema = z.object({
  ownerId: z.string().uuid(),
  orchestrationMode: z.enum(['MANUAL', 'NATURAL', 'ROUND_ROBIN', 'MODERATOR']).optional(),
  allowAgentToAgent: z.boolean().optional(),
  maxAgentTurns: z.number().int().min(1).max(20).optional(),
  sharedContext: z.string().trim().max(30_000).nullable().optional(),
  sharedRules: z.string().trim().max(30_000).nullable().optional(),
  sharedKnowledge: z.string().trim().max(30_000).nullable().optional(),
})

const updateRoomCharacterSchema = z.object({
  ownerId: z.string().uuid(),
  replyWeight: z.number().min(0).max(1),
  followUpChance: z.number().min(0).max(1),
  replyStyle: z.enum(['COMPACT', 'NATURAL', 'QUICK', 'DETAILED']).default('NATURAL'),
})

function hidePrivateReasoning<T extends { role: string; content: string }>(message: T): T {
  if (message.role !== 'ASSISTANT') return message
  return {
    ...message,
    content: sanitizeModelReply(message.content) || 'Phản hồi này đã bị ẩn vì chỉ chứa nội dung suy luận nội bộ.',
  }
}

router.get('/', async (request, response) => {
  const userId = z.string().uuid().parse(request.query.userId)
  const rooms = await prisma.chatRoom.findMany({
    where: {
      isArchived: false,
      OR: [{ ownerId: userId }, { members: { some: { userId } } }],
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      characters: {
        where: { isActive: true },
        orderBy: { position: 'asc' },
        include: { character: true },
      },
      messages: { orderBy: { sequence: 'desc' }, take: 1 },
      _count: { select: { messages: true, members: true } },
    },
  })
  response.json({
    data: rooms.map((room) => ({
      ...room,
      messages: room.messages.map(hidePrivateReasoning),
    })),
  })
})

router.get('/:roomId', async (request, response) => {
  const roomId = z.string().uuid().parse(request.params.roomId)
  const beforeSequence = request.query.beforeSequence
    ? z.coerce.number().int().positive().parse(request.query.beforeSequence)
    : undefined
  const limit = z.coerce.number().int().min(1).max(100).default(50).parse(request.query.limit)

  const room = await prisma.chatRoom.findFirst({
    where: { id: roomId, isArchived: false },
    include: {
      owner: { select: { id: true, displayName: true, avatarUrl: true } },
      characters: {
        where: { isActive: true },
        orderBy: { position: 'asc' },
        include: { character: true },
      },
      messages: {
        where: beforeSequence ? { sequence: { lt: beforeSequence } } : undefined,
        orderBy: { sequence: 'desc' },
        take: limit,
        include: {
          authorUser: { select: { id: true, displayName: true, avatarUrl: true } },
          authorCharacter: true,
          parent: {
            select: {
              authorUser: { select: { displayName: true } },
              authorCharacter: { select: { name: true } },
            },
          },
          reactions: true,
        },
      },
      runs: {
        where: { status: { in: ['QUEUED', 'RUNNING'] } },
        orderBy: { queuedAt: 'asc' },
        include: {
          character: { select: { id: true, name: true, initials: true, avatarColor: true } },
        },
      },
      memory: true,
    },
  })

  if (!room) throw new HttpError(404, 'Không tìm thấy nhóm chat.')
  response.json({ data: { ...room, messages: room.messages.reverse().map(hidePrivateReasoning) } })
})

router.post('/', async (request, response) => {
  const input = createRoomSchema.parse(request.body)
  const distinctCharacterIds = [...new Set(input.characterIds)]

  const charactersFound = await prisma.character.count({
    where: { id: { in: distinctCharacterIds }, isActive: true },
  })
  if (charactersFound !== distinctCharacterIds.length) {
    throw new HttpError(422, 'Một hoặc nhiều nhân vật không tồn tại hoặc đã bị tắt.')
  }

  const room = await prisma.chatRoom.create({
    data: {
      ownerId: input.ownerId,
      name: input.name,
      description: input.description,
      sharedContext: input.sharedContext,
      sharedRules: input.sharedRules,
      sharedKnowledge: input.sharedKnowledge,
      orchestrationMode: input.orchestrationMode,
      allowAgentToAgent: input.allowAgentToAgent,
      maxAgentTurns: input.maxAgentTurns,
      members: { create: { userId: input.ownerId, role: 'OWNER' } },
      characters: {
        create: distinctCharacterIds.map((characterId, position) => ({ characterId, position })),
      },
    },
    include: { characters: { include: { character: true }, orderBy: { position: 'asc' } } },
  })
  response.status(201).json({ data: room })
})

router.patch('/:roomId', async (request, response) => {
  const roomId = z.string().uuid().parse(request.params.roomId)
  const { ownerId, ...input } = updateRoomSettingsSchema.parse(request.body)
  const room = await prisma.chatRoom.findFirst({ where: { id: roomId, ownerId, isArchived: false }, select: { id: true } })
  if (!room) throw new HttpError(404, 'Không tìm thấy nhóm chat thuộc tài khoản này.')

  const updated = await prisma.chatRoom.update({
    where: { id: roomId },
    data: input,
  })
  response.json({ data: updated })
})

router.delete('/:roomId', async (request, response) => {
  const roomId = z.string().uuid().parse(request.params.roomId)
  const ownerId = z.string().uuid().parse(request.query.ownerId)

  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`
    const room = await transaction.chatRoom.findFirst({
      where: { id: roomId, ownerId, isArchived: false },
      select: { id: true },
    })
    if (!room) throw new HttpError(404, 'Không tìm thấy nhóm chat thuộc tài khoản này.')

    const finishedAt = new Date()
    await transaction.aiRun.updateMany({
      where: { roomId, status: { in: ['QUEUED', 'RUNNING'] } },
      data: {
        status: 'CANCELLED',
        finishedAt,
        errorCode: 'ROOM_DELETED',
        errorMessage: 'Cuộc hội thoại đã bị xóa trước khi lượt trả lời hoàn tất.',
      },
    })
    await transaction.chatRoom.update({
      where: { id: roomId },
      data: { isArchived: true, updatedAt: finishedAt },
    })
  })

  response.status(204).send()
})

router.patch('/:roomId/characters/:characterId', async (request, response) => {
  const roomId = z.string().uuid().parse(request.params.roomId)
  const characterId = z.string().uuid().parse(request.params.characterId)
  const input = updateRoomCharacterSchema.parse(request.body)
  const room = await prisma.chatRoom.findFirst({ where: { id: roomId, ownerId: input.ownerId, isArchived: false }, select: { id: true } })
  if (!room) throw new HttpError(404, 'Không tìm thấy nhóm chat thuộc tài khoản này.')

  const membership = await prisma.roomCharacter.findFirst({
    where: { roomId, characterId, isActive: true, character: { isActive: true } },
    select: { roomId: true },
  })
  if (!membership) throw new HttpError(404, 'Nhân vật không còn trong nhóm chat này.')

  const updated = await prisma.roomCharacter.update({
    where: { roomId_characterId: { roomId, characterId } },
    data: { replyWeight: input.replyWeight, followUpChance: input.followUpChance, replyStyle: input.replyStyle },
    include: { character: true },
  })
  response.json({ data: updated })
})

router.delete('/:roomId/characters/:characterId', async (request, response) => {
  const roomId = z.string().uuid().parse(request.params.roomId)
  const characterId = z.string().uuid().parse(request.params.characterId)
  const ownerId = z.string().uuid().parse(request.query.ownerId)

  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`
    const room = await transaction.chatRoom.findFirst({ where: { id: roomId, ownerId, isArchived: false }, select: { id: true } })
    if (!room) throw new HttpError(404, 'Không tìm thấy nhóm chat thuộc tài khoản này.')
    const activeMemberships = await transaction.roomCharacter.findMany({
      where: { roomId, isActive: true, character: { isActive: true } },
      select: { characterId: true },
    })
    if (!activeMemberships.some((item) => item.characterId === characterId)) {
      throw new HttpError(404, 'Nhân vật không còn trong nhóm chat này.')
    }
    if (activeMemberships.length <= 1) {
      throw new HttpError(422, 'Nhóm chat phải giữ lại ít nhất một nhân vật AI.')
    }

    await transaction.roomCharacter.update({
      where: { roomId_characterId: { roomId, characterId } },
      data: { isActive: false },
    })
    await transaction.aiRun.updateMany({
      where: { roomId, characterId, status: { in: ['QUEUED', 'RUNNING'] } },
      data: {
        status: 'CANCELLED',
        finishedAt: new Date(),
        errorCode: 'REMOVED_FROM_ROOM',
        errorMessage: 'Nhân vật đã được gỡ khỏi nhóm chat trước khi hoàn tất lượt trả lời.',
      },
    })
  })

  response.status(204).send()
})

router.post('/:roomId/messages', async (request, response) => {
  const roomId = z.string().uuid().parse(request.params.roomId)
  const input = createMessageSchema.parse(request.body)

  const result = await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`

    const room = await transaction.chatRoom.findFirst({
      where: { id: roomId, isArchived: false },
      select: {
        id: true,
        allowAgentToAgent: true,
        maxAgentTurns: true,
        characters: {
          where: { isActive: true },
          orderBy: { position: 'asc' },
          select: { characterId: true },
        },
      },
    })
    if (!room) throw new HttpError(404, 'Không tìm thấy nhóm chat.')

    const membership = await transaction.roomMember.findUnique({
      where: { roomId_userId: { roomId, userId: input.authorUserId } },
    })
    if (!membership) throw new HttpError(403, 'Bạn không phải thành viên của nhóm chat này.')

    const latest = await transaction.message.aggregate({
      where: { roomId },
      _max: { sequence: true },
    })
    const message = await transaction.message.create({
      data: {
        roomId,
        authorUserId: input.authorUserId,
        parentId: input.parentId,
        role: 'USER',
        content: input.content,
        sequence: (latest._max.sequence ?? 0) + 1,
      },
      include: { authorUser: { select: { id: true, displayName: true, avatarUrl: true } } },
    })
    await transaction.chatRoom.update({ where: { id: roomId }, data: { updatedAt: new Date() } })

    return {
      message,
      orchestration: {
        allowAgentToAgent: room.allowAgentToAgent,
        maxAgentTurns: room.maxAgentTurns,
        candidateCharacterIds: room.characters.map((item) => item.characterId),
      },
    }
  })

  const queued = await queueAgentReplies(roomId, result.message.id, input.authorUserId)
  response.status(201).json({
    data: {
      ...result,
      orchestration: {
        ...result.orchestration,
        runs: queued.runs,
        missingProviders: queued.missingProviders,
      },
    },
  })
})

export const roomRoutes = router
