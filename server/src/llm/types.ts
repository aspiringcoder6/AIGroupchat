export interface GenerateReplyInput {
  apiKey: string
  model: string
  systemPrompt: string
  conversationPrompt: string
  temperature: number
  topP: number
  maxOutputTokens: number
  responseFormat?: 'CHAT_BUBBLES' | 'JSON_OBJECT'
}

export interface GenerateReplyResult {
  text: string
  inputTokens?: number
  outputTokens?: number
  providerRequestId?: string
}

export interface LlmProvider {
  generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult>
}
