import type { ApiProvider } from '../generated/prisma/enums.js'
import { googleAiProvider } from './google.js'
import { groqProvider } from './groq.js'
import type { LlmProvider } from './types.js'

const providers: Partial<Record<ApiProvider, LlmProvider>> = {
  GROQ: groqProvider,
  GOOGLE: googleAiProvider,
}

export function getLlmProvider(provider: ApiProvider): LlmProvider {
  const llmProvider = providers[provider]
  if (!llmProvider) {
    throw new Error('Nhà cung cấp OpenAI cũ không còn được hỗ trợ. Hãy chuyển nhân vật sang Groq hoặc Google AI.')
  }
  return llmProvider
}
