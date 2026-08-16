const PRIVATE_REASONING_TAG = /<\s*(think|analysis|reasoning)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi
const PRIVATE_REASONING_OPEN = /<\s*(?:think|analysis|reasoning)\b[^>]*>/i
const PRIVATE_REASONING_CLOSE = /<\s*\/\s*(?:think|analysis|reasoning)\s*>/gi
const PRIVATE_REASONING_HEADING = /^(?:here(?:'|’)s\s+(?:a\s+)?thinking process|thinking process|internal (?:analysis|reasoning)|analysis of (?:the )?(?:input|request|conversation))\s*[:：]/i

/**
 * Keeps provider reasoning out of user-visible chat and future conversation context.
 * Closed private blocks are removed; an unfinished private block is discarded from
 * its opening tag onward because the final answer may not have been generated yet.
 */
export function sanitizeModelReply(raw: string) {
  let cleaned = raw.replace(/\r\n/g, '\n').trim()

  let previous = ''
  while (previous !== cleaned) {
    previous = cleaned
    cleaned = cleaned.replace(PRIVATE_REASONING_TAG, '').trim()
  }

  const unfinishedPrivateBlock = cleaned.search(PRIVATE_REASONING_OPEN)
  if (unfinishedPrivateBlock >= 0) cleaned = cleaned.slice(0, unfinishedPrivateBlock).trim()

  cleaned = cleaned.replace(PRIVATE_REASONING_CLOSE, '').trim()
  const headingCandidate = cleaned.replace(/^[\s#*_>\-]+/, '')
  if (PRIVATE_REASONING_HEADING.test(headingCandidate)) return ''

  return cleaned
}
