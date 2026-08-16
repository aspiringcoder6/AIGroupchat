import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import { sanitizeModelReply } from './sanitize.js'
import type { GenerateReplyInput, GenerateReplyResult, LlmProvider } from './types.js'

function supportsSamplingControls(model: string) {
  return !/^gemini-3(?:\.|-)/i.test(model)
}

function thinkingControls(model: string) {
  if (/^gemini-2\.5-(?:flash|flash-lite)(?:$|-)/i.test(model)) {
    return { includeThoughts: false, thinkingBudget: 0 }
  }
  if (/^gemini-3(?:\.|-)/i.test(model)) {
    return { includeThoughts: false, thinkingLevel: ThinkingLevel.MINIMAL }
  }
  return { includeThoughts: false }
}

export const googleAiProvider: LlmProvider = {
  async generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult> {
    const client = new GoogleGenAI({ apiKey: input.apiKey })
    const response = await client.models.generateContent({
      model: input.model,
      contents: input.conversationPrompt,
      config: {
        systemInstruction: input.systemPrompt,
        maxOutputTokens: input.maxOutputTokens,
        ...(supportsSamplingControls(input.model)
          ? { temperature: input.temperature, topP: input.topP }
          : {}),
        thinkingConfig: thinkingControls(input.model),
        ...(input.responseFormat === 'CHAT_BUBBLES'
          ? {
              responseMimeType: 'application/json',
              responseJsonSchema: {
                type: 'object',
                properties: {
                  messages: {
                    type: 'array',
                    items: { type: 'string' },
                    minItems: 1,
                    maxItems: 4,
                  },
                },
                required: ['messages'],
                additionalProperties: false,
              },
            }
          : input.responseFormat === 'JSON_OBJECT'
            ? { responseMimeType: 'application/json' }
            : {}),
      },
    })

    const text = sanitizeModelReply(response.text ?? '')
    if (!text) throw new Error('Phản hồi Google AI đã bị chặn vì chỉ chứa suy luận nội bộ, không có câu trả lời cuối.')

    return {
      text,
      inputTokens: response.usageMetadata?.promptTokenCount,
      outputTokens: response.usageMetadata?.candidatesTokenCount,
    }
  },
}
