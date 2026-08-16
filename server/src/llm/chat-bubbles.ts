import { sanitizeModelReply } from './sanitize.js'

export type ReplyStyleValue = 'COMPACT' | 'NATURAL' | 'QUICK' | 'DETAILED'

const styleRules: Record<ReplyStyleValue, { maxBubbles: number; maxChars: number; prompt: string }> = {
  COMPACT: {
    maxBubbles: 1,
    maxChars: 900,
    prompt: 'Gọn: trả lời trong đúng 1 bong bóng, đi thẳng vào ý chính.',
  },
  NATURAL: {
    maxBubbles: 3,
    maxChars: 420,
    prompt: 'Tự nhiên: dùng 1–3 bong bóng như chat thật; mỗi bong bóng chứa một nhịp ý hoàn chỉnh.',
  },
  QUICK: {
    maxBubbles: 4,
    maxChars: 240,
    prompt: 'Chat nhanh: ưu tiên 2–4 bong bóng rất ngắn, trực tiếp và có thể dùng một câu hỏi follow-up.',
  },
  DETAILED: {
    maxBubbles: 2,
    maxChars: 760,
    prompt: 'Chi tiết: dùng 1–2 bong bóng dài hơn để giải thích rõ nhưng không viết thành bài luận.',
  },
}

export function replyStylePrompt(style: ReplyStyleValue) {
  return `${styleRules[style].prompt}
Trả về đúng một JSON object theo mẫu {"messages":["Tin nhắn 1","Tin nhắn 2"]}.
Mỗi phần tử trong messages là một bong bóng chat hoàn chỉnh. Không dùng Markdown fence và không thêm trường khác.`
}

function parseJsonMessages(text: string) {
  const withoutFence = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const candidates = [withoutFence]
  const objectStart = withoutFence.indexOf('{')
  const objectEnd = withoutFence.lastIndexOf('}')
  if (objectStart >= 0 && objectEnd > objectStart) candidates.push(withoutFence.slice(objectStart, objectEnd + 1))

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as { messages?: unknown }
      if (Array.isArray(parsed.messages)) {
        return parsed.messages.filter((item): item is string => typeof item === 'string')
      }
    } catch {
      // Fall back to semantic text splitting when a provider ignores JSON mode.
    }
  }
  return null
}

function splitLongText(text: string, limit: number) {
  const parts: string[] = []
  let remaining = text.trim()
  while (remaining.length > limit) {
    const window = remaining.slice(0, limit + 1)
    const boundaries = [
      window.lastIndexOf('\n'),
      window.lastIndexOf('. ') + 1,
      window.lastIndexOf('? ') + 1,
      window.lastIndexOf('! ') + 1,
      window.lastIndexOf('… ') + 1,
      window.lastIndexOf(' '),
    ]
    const preferred = Math.max(...boundaries)
    const cutAt = preferred >= Math.floor(limit * 0.55) ? preferred : limit
    parts.push(remaining.slice(0, cutAt).trim())
    remaining = remaining.slice(cutAt).trim()
  }
  if (remaining) parts.push(remaining)
  return parts
}

function fallbackTextMessages(text: string) {
  const paragraphs = text.split(/\n\s*\n+/).map((item) => item.trim()).filter(Boolean)
  if (paragraphs.length > 1) return paragraphs
  return text.split(/(?<=[.!?…])\s+(?=[\p{Lu}\p{N}"“])/u).map((item) => item.trim()).filter(Boolean)
}

export function parseReplyBubbles(raw: string, style: ReplyStyleValue) {
  const safeText = sanitizeModelReply(raw)
  if (!safeText) return []

  const parsed = parseJsonMessages(safeText)
  const sourceMessages = (parsed ?? fallbackTextMessages(safeText))
    .map((item) => sanitizeModelReply(item).replace(/\n{3,}/g, '\n\n').trim())
    .filter(Boolean)
  if (!sourceMessages.length) return []

  const rule = styleRules[style]
  if (style === 'COMPACT') return [sourceMessages.join('\n\n')]

  const splitMessages = sourceMessages.flatMap((item) => splitLongText(item, rule.maxChars))
  if (splitMessages.length <= rule.maxBubbles) return splitMessages

  return [
    ...splitMessages.slice(0, rule.maxBubbles - 1),
    splitMessages.slice(rule.maxBubbles - 1).join(' '),
  ]
}

export function bubbleDelayMs(style: ReplyStyleValue, messageLength: number, random = Math.random()) {
  if (style === 'COMPACT') return 0
  const base = style === 'QUICK' ? 650 : style === 'DETAILED' ? 1_150 : 850
  const typingTime = Math.min(650, Math.round(messageLength * 2.2))
  return base + typingTime + Math.round(random * 350)
}
