import { setImmediate } from 'node:timers'
import { setTimeout as wait } from 'node:timers/promises'
import type { ApiProvider, Character, ChatRoom } from '../generated/prisma/client.js'
import { decryptSecret } from '../lib/encryption.js'
import { getLlmProvider } from '../llm/index.js'
import { bubbleDelayMs, parseReplyBubbles, replyStylePrompt, type ReplyStyleValue } from '../llm/chat-bubbles.js'
import { sanitizeModelReply } from '../llm/sanitize.js'
import { prisma } from '../lib/prisma.js'
import { loadMemoryAwareContext, maybeCompactRoomMemory, type ConversationContextMessage } from './conversation-memory.js'

type RoomCharacterWithCharacter = {
  position: number
  replyWeight: number
  followUpChance: number
  replyStyle: ReplyStyleValue
  character: Character
}

type MessageWithAuthors = ConversationContextMessage

interface PlannedTurn {
  character: Character
  trigger: 'USER_MESSAGE' | 'DIRECT_MENTION' | 'AUTO_FOLLOWUP'
}

const roomRunSequences = new Map<string, Promise<void>>()

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
}

function pickWeightedCharacter(characters: RoomCharacterWithCharacter[]) {
  const weighted = characters.filter((item) => item.replyWeight > 0)
  if (!weighted.length) return characters[0]
  const total = weighted.reduce((sum, item) => sum + item.replyWeight, 0)
  let cursor = Math.random() * total
  for (const item of weighted) {
    cursor -= item.replyWeight
    if (cursor <= 0) return item
  }
  return weighted.at(-1)
}

export function planTurns(
  room: Pick<ChatRoom, 'orchestrationMode' | 'allowAgentToAgent' | 'maxAgentTurns'>,
  characters: RoomCharacterWithCharacter[],
  triggerContent: string,
  lastCharacterId?: string,
): PlannedTurn[] {
  if (!characters.length) return []

  const normalizedContent = normalize(triggerContent)
  const mentioned = characters.find(({ character }) => normalizedContent.includes(normalize(character.name)))
  const lastIndex = characters.findIndex(({ character }) => character.id === lastCharacterId)
  const rotated = lastIndex >= 0
    ? [...characters.slice(lastIndex + 1), ...characters.slice(0, lastIndex + 1)]
    : characters
  const eligible = rotated.filter((item) => item.replyWeight > 0)
  const fallbackPool = eligible.length ? eligible : rotated
  let first: RoomCharacterWithCharacter | undefined

  if (mentioned && (mentioned.replyWeight > 0 || !eligible.length)) first = mentioned
  else if (room.orchestrationMode === 'ROUND_ROBIN' || room.orchestrationMode === 'MANUAL') first = fallbackPool[0]
  else if (room.orchestrationMode === 'MODERATOR') {
    first = fallbackPool.reduce((best, item) => item.replyWeight > best.replyWeight ? item : best)
  } else first = pickWeightedCharacter(fallbackPool)

  if (!first) return []
  const turns: PlannedTurn[] = [{
    character: first.character,
    trigger: mentioned?.character.id === first.character.id ? 'DIRECT_MENTION' : 'USER_MESSAGE',
  }]
  const turnLimit = Math.min(room.maxAgentTurns, characters.length)
  if (!room.allowAgentToAgent || room.orchestrationMode === 'MANUAL' || turnLimit <= 1) return turns

  let followUpCandidates = rotated.filter((item) => item.character.id !== first.character.id && item.replyWeight > 0)
  if (room.orchestrationMode === 'MODERATOR') {
    followUpCandidates = [...followUpCandidates].sort((a, b) => b.followUpChance - a.followUpChance)
  }
  for (const item of followUpCandidates) {
    if (turns.length >= turnLimit) break
    if (item.followUpChance > 0 && Math.random() <= item.followUpChance) {
      turns.push({ character: item.character, trigger: 'AUTO_FOLLOWUP' })
    }
  }

  return turns
}

function buildSystemPrompt(character: Character, room: ChatRoom, replyStyle: ReplyStyleValue) {
  return `${character.systemPrompt}

Bạn đang tham gia nhóm chat tiếng Việt “${room.name}”.
- Chỉ viết nội dung câu trả lời của ${character.name}, không thêm nhãn tên ở đầu.
- Có thể đồng tình, phản biện hoặc đặt câu hỏi trực tiếp cho người dùng và các nhân vật AI khác.
- Đọc kỹ tin nhắn mới nhất; đừng lặp lại ý đã có chỉ để thể hiện sự đồng tình.
- Giữ câu trả lời tự nhiên, cụ thể và thường trong khoảng 1–3 đoạn ngắn.
- Không nói rằng bạn là trợ lý duy nhất; đây là một cuộc trò chuyện nhóm.
- Chỉ đưa ra câu trả lời cuối. Tuyệt đối không hiển thị quá trình suy nghĩ, phân tích nội bộ, checklist hay thẻ <think>.
${replyStylePrompt(replyStyle)}
${room.sharedContext ? `\nBối cảnh chung của nhóm:\n${room.sharedContext}` : ''}
${room.sharedRules ? `\nLuật chung bắt buộc tuân thủ:\n${room.sharedRules}` : ''}
${room.sharedKnowledge ? `\nKiến thức chung được chia sẻ:\n${room.sharedKnowledge}` : ''}`
}

function buildConversationPrompt(messages: MessageWithAuthors[], character: Character, memoryPrompt: string) {
  const transcript = messages.flatMap((message) => {
    const name = message.authorCharacter?.name ?? message.authorUser?.displayName ?? 'Hệ thống'
    const content = message.role === 'ASSISTANT' ? sanitizeModelReply(message.content) : message.content
    return content ? [`[${name}]: ${content}`] : []
  }).join('\n\n')

  const latest = messages.at(-1)
  const latestName = latest?.authorCharacter?.name ?? latest?.authorUser?.displayName ?? 'người dùng'
  return `${memoryPrompt ? `${memoryPrompt}\n\n` : ''}Đây là phần gần nhất của cuộc trò chuyện. Khi có khác biệt, nội dung gần nhất được ưu tiên hơn bộ nhớ dài hạn:\n\n${transcript}\n\nTin nhắn mới nhất là của ${latestName}. Hãy tiếp tục cuộc trò chuyện với tư cách ${character.name}. Nếu có điểm đáng tranh luận, hãy nói rõ bạn đang phản hồi ai.`
}

function safeProviderError(error: unknown) {
  if (error instanceof Error) {
    const message = error.message.replace(/sk-[A-Za-z0-9_-]+/g, '[API_KEY]')
    return message.slice(0, 1500)
  }
  return 'Nhà cung cấp AI trả về lỗi không xác định.'
}

async function executeRun(runId: string, userId: string) {
  const run = await prisma.aiRun.findUnique({
    where: { id: runId },
    include: { character: true, room: true },
  })
  if (!run || run.status !== 'QUEUED') return
  if (run.room.isArchived) {
    await prisma.aiRun.update({
      where: { id: run.id },
      data: {
        status: 'CANCELLED',
        finishedAt: new Date(),
        errorCode: 'ROOM_DELETED',
        errorMessage: 'Cuộc hội thoại đã bị xóa trước khi lượt trả lời bắt đầu.',
      },
    })
    return
  }

  const membershipConfig = await prisma.roomCharacter.findUnique({
    where: { roomId_characterId: { roomId: run.roomId, characterId: run.characterId } },
    select: { isActive: true, replyStyle: true },
  })
  if (!membershipConfig?.isActive) {
    await prisma.aiRun.update({
      where: { id: run.id },
      data: { status: 'CANCELLED', finishedAt: new Date(), errorCode: 'REMOVED_FROM_ROOM' },
    })
    return
  }
  const replyStyle = membershipConfig.replyStyle as ReplyStyleValue

  const credential = await prisma.apiCredential.findUnique({
    where: { userId_provider: { userId, provider: run.provider } },
  })
  if (!credential?.isActive) {
    await prisma.aiRun.update({
      where: { id: run.id },
      data: { status: 'SKIPPED', finishedAt: new Date(), errorCode: 'API_KEY_MISSING' },
    })
    return
  }

  const startedAt = new Date()
  await prisma.aiRun.update({ where: { id: run.id }, data: { status: 'RUNNING', startedAt } })

  try {
    const context = await loadMemoryAwareContext(run.roomId, run.characterId)
    const messages = context.messages

    const provider = getLlmProvider(run.provider)
    const result = await provider.generateReply({
      apiKey: decryptSecret(credential.encryptedApiKey),
      model: run.model,
      systemPrompt: buildSystemPrompt(run.character, run.room, replyStyle),
      conversationPrompt: buildConversationPrompt(messages, run.character, context.memoryPrompt),
      temperature: run.character.temperature,
      topP: run.character.topP,
      maxOutputTokens: run.character.maxOutputTokens,
      responseFormat: 'CHAT_BUBBLES',
    })
    const bubbles = parseReplyBubbles(result.text, replyStyle)
    if (!bubbles.length) throw new Error('Phản hồi đã bị chặn vì chỉ chứa suy luận nội bộ, không có câu trả lời cuối.')

    const outputMessages: Array<{ id: string }> = []
    for (const [partIndex, content] of bubbles.entries()) {
      if (partIndex > 0) await wait(bubbleDelayMs(replyStyle, content.length))
      const outputMessage = await prisma.$transaction(async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${run.roomId}))`
        const [currentRun, membership, room] = await Promise.all([
          transaction.aiRun.findUnique({ where: { id: run.id }, select: { status: true } }),
          transaction.roomCharacter.findUnique({
            where: { roomId_characterId: { roomId: run.roomId, characterId: run.characterId } },
            select: { isActive: true },
          }),
          transaction.chatRoom.findUnique({ where: { id: run.roomId }, select: { isArchived: true } }),
        ])
        if (currentRun?.status !== 'RUNNING' || !membership?.isActive || !room || room.isArchived) return null
        const latest = await transaction.message.aggregate({
          where: { roomId: run.roomId },
          _max: { sequence: true },
        })
        const message = await transaction.message.create({
          data: {
            roomId: run.roomId,
            authorCharacterId: run.characterId,
            parentId: partIndex === 0 ? messages.at(-1)?.id : undefined,
            role: 'ASSISTANT',
            content,
            sequence: (latest._max.sequence ?? 0) + 1,
            metadata: {
              provider: run.provider,
              model: run.model,
              runId: run.id,
              bubbleGroupId: run.id,
              partIndex,
              partCount: bubbles.length,
              replyStyle,
            },
          },
        })
        await transaction.chatRoom.update({ where: { id: run.roomId }, data: { updatedAt: new Date() } })
        return message
      })
      if (!outputMessage) return
      outputMessages.push(outputMessage)
    }

    const finishedAt = new Date()
    const latencyMs = finishedAt.getTime() - startedAt.getTime()
    const completedRun = await prisma.aiRun.updateMany({
      where: { id: run.id, status: 'RUNNING' },
      data: {
        status: 'COMPLETED',
        outputMessageId: outputMessages[0]?.id,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        providerRequestId: result.providerRequestId,
        latencyMs,
        finishedAt,
      },
    })
    if (!completedRun.count || !outputMessages[0]) return

    if (latencyMs >= run.room.slowReplyAfterMs) {
      await prisma.notification.create({
        data: {
          userId,
          roomId: run.roomId,
          type: 'AI_REPLY_COMPLETED',
          title: `${run.character.name} đã trả lời`,
          body: `Phản hồi hoàn tất sau ${Math.ceil(latencyMs / 1000)} giây.`,
          metadata: { runId: run.id, messageId: outputMessages[0].id, bubbleCount: outputMessages.length, latencyMs },
        },
      })
    }
  } catch (error) {
    const errorMessage = safeProviderError(error)
    await prisma.$transaction([
      prisma.aiRun.update({
        where: { id: run.id },
        data: { status: 'FAILED', finishedAt: new Date(), errorCode: 'PROVIDER_ERROR', errorMessage },
      }),
      prisma.notification.create({
        data: {
          userId,
          roomId: run.roomId,
          type: 'AI_REPLY_FAILED',
          title: `${run.character.name} chưa thể trả lời`,
          body: 'Hãy kiểm tra khóa API, tên model hoặc hạn mức của nhà cung cấp.',
          metadata: { runId: run.id },
        },
      }),
    ])
  }
}

async function executeRunSequence(roomId: string, runIds: string[], userId: string) {
  for (const runId of runIds) await executeRun(runId, userId)
  try {
    await maybeCompactRoomMemory(roomId, userId)
  } catch (error) {
    console.error(`Không thể cập nhật bộ nhớ dài hạn của phòng ${roomId}:`, safeProviderError(error))
  }
}

function enqueueRunSequence(roomId: string, runIds: string[], userId: string) {
  const previous = roomRunSequences.get(roomId) ?? Promise.resolve()
  const next = previous
    .catch(() => undefined)
    .then(() => executeRunSequence(roomId, runIds, userId))
    .catch((error) => console.error(`Không thể tiếp tục hàng đợi AI của phòng ${roomId}:`, safeProviderError(error)))
  roomRunSequences.set(roomId, next)
  void next.finally(() => {
    if (roomRunSequences.get(roomId) === next) roomRunSequences.delete(roomId)
  })
}

export async function resumePendingRuns() {
  await prisma.aiRun.updateMany({
    where: { status: { in: ['QUEUED', 'RUNNING'] }, room: { isArchived: true } },
    data: {
      status: 'CANCELLED',
      finishedAt: new Date(),
      errorCode: 'ROOM_DELETED',
      errorMessage: 'Cuộc hội thoại đã bị xóa trước khi lượt trả lời hoàn tất.',
    },
  })
  const pendingRuns = await prisma.aiRun.findMany({
    where: { status: { in: ['QUEUED', 'RUNNING'] }, room: { isArchived: false } },
    orderBy: { queuedAt: 'asc' },
    include: { room: { select: { ownerId: true } } },
  })
  if (!pendingRuns.length) return 0

  await prisma.aiRun.updateMany({
    where: { id: { in: pendingRuns.map((run) => run.id) }, status: 'RUNNING' },
    data: { status: 'QUEUED', startedAt: null },
  })

  const byRoom = new Map<string, { userId: string; runIds: string[] }>()
  for (const run of pendingRuns) {
    const current = byRoom.get(run.roomId) ?? { userId: run.room.ownerId, runIds: [] }
    current.runIds.push(run.id)
    byRoom.set(run.roomId, current)
  }
  for (const [roomId, item] of byRoom) {
    setImmediate(() => enqueueRunSequence(roomId, item.runIds, item.userId))
  }
  return pendingRuns.length
}

export async function queueAgentReplies(roomId: string, triggerMessageId: string, userId: string) {
  const room = await prisma.chatRoom.findFirst({
    where: { id: roomId, isArchived: false },
    include: {
      characters: {
        where: { isActive: true, character: { isActive: true } },
        orderBy: { position: 'asc' },
        include: { character: true },
      },
      messages: { orderBy: { sequence: 'desc' }, take: 2 },
    },
  })
  if (!room) return { runs: [], missingProviders: [] as ApiProvider[] }

  const credentials = await prisma.apiCredential.findMany({
    where: { userId, isActive: true },
    select: { provider: true },
  })
  const configuredProviders = new Set(credentials.map((item) => item.provider))
  const availableCharacters = room.characters.filter((item) => configuredProviders.has(item.character.provider))
  const triggerMessage = room.messages.find((message) => message.id === triggerMessageId)
    ?? await prisma.message.findUnique({ where: { id: triggerMessageId } })
  if (!triggerMessage) return { runs: [], missingProviders: [] as ApiProvider[] }

  const lastCharacterId = room.messages.find((message) => message.authorCharacterId)?.authorCharacterId ?? undefined
  const turns = planTurns(room, availableCharacters, triggerMessage.content, lastCharacterId)
  const missingProviders = [...new Set(
    room.characters
      .map((item) => item.character.provider)
      .filter((provider) => !configuredProviders.has(provider)),
  )]

  const runs = await prisma.$transaction(turns.map((turn) => prisma.aiRun.create({
    data: {
      roomId,
      characterId: turn.character.id,
      triggerMessageId,
      trigger: turn.trigger,
      provider: turn.character.provider,
      model: turn.character.model,
      status: 'QUEUED',
      promptSnapshot: {
        plannedAt: new Date().toISOString(),
        orchestrationMode: room.orchestrationMode,
        replyWeight: room.characters.find((item) => item.character.id === turn.character.id)?.replyWeight,
        followUpChance: room.characters.find((item) => item.character.id === turn.character.id)?.followUpChance,
        replyStyle: room.characters.find((item) => item.character.id === turn.character.id)?.replyStyle,
      },
    },
    include: { character: { select: { id: true, name: true, initials: true, avatarColor: true } } },
  })))

  if (runs.length) setImmediate(() => enqueueRunSequence(roomId, runs.map((run) => run.id), userId))
  return { runs, missingProviders }
}
