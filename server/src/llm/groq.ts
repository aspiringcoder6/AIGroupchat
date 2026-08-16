import Groq from 'groq-sdk'
import { DEFAULT_MODEL_BY_PROVIDER } from './model-catalog.js'
import { sanitizeModelReply } from './sanitize.js'
import type { GenerateReplyInput, GenerateReplyResult, LlmProvider } from './types.js'

export const GROQ_DEFAULT_MODEL = DEFAULT_MODEL_BY_PROVIDER.GROQ

export const groqProvider: LlmProvider = {
  async generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult> {
    const client = new Groq({ apiKey: input.apiKey, timeout: 30_000, maxRetries: 1 })
    const reasoningControls = /^qwen\/qwen3(?:\.|[-/])/i.test(input.model)
      ? { reasoning_effort: 'none' as const, reasoning_format: 'hidden' as const }
      : { include_reasoning: false }
    const response = await client.chat.completions.create({
      model: input.model,
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.conversationPrompt },
      ],
      temperature: input.temperature,
      top_p: input.topP,
      max_completion_tokens: input.maxOutputTokens,
      ...reasoningControls,
      ...(input.responseFormat
        ? { response_format: { type: 'json_object' as const } }
        : {}),
    })

    const text = sanitizeModelReply(response.choices[0]?.message?.content ?? '')
    if (!text) throw new Error('Phản hồi Groq đã bị chặn vì chỉ chứa suy luận nội bộ, không có câu trả lời cuối.')

    return {
      text,
      inputTokens: response.usage?.prompt_tokens,
      outputTokens: response.usage?.completion_tokens,
      providerRequestId: response.id,
    }
  },
}
