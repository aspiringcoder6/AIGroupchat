export type ModelProvider = 'GROQ' | 'GOOGLE'
export type ModelRelativeCost = 'LOW' | 'MEDIUM' | 'HIGH'
export type ModelRelativeStrength = 'FAST' | 'BALANCED' | 'STRONG'

export interface ModelCatalogEntry {
  id: string
  provider: ModelProvider
  name: string
  optionLabel: string
  description: string
  recommendation: string
  relativeCost: ModelRelativeCost
  relativeStrength: ModelRelativeStrength
  freeTier: boolean
  freeTierNote: string
  inputPricePerMillion: number
  outputPricePerMillion: number
  priceNote?: string
  contextWindow: number
  maxOutputTokens: number
  status: 'STABLE' | 'PREVIEW'
  recommended: boolean
  sourceUrl: string
}

export const MODEL_CATALOG_REVIEWED_AT = '2026-08-16'

export const DEFAULT_MODEL_BY_PROVIDER: Record<ModelProvider, string> = {
  GROQ: 'openai/gpt-oss-20b',
  GOOGLE: 'gemini-3.5-flash-lite',
}

export const MODEL_CATALOG: readonly ModelCatalogEntry[] = [
  {
    id: 'openai/gpt-oss-20b',
    provider: 'GROQ',
    name: 'GPT-OSS 20B',
    optionLabel: 'rẻ nhất · nhanh nhất',
    description: 'Model ổn định, phản hồi rất nhanh; phù hợp hội thoại thường và nhiều lượt AI nối tiếp.',
    recommendation: 'Nên dùng mặc định để tiết kiệm quota và giữ nhịp chat nhanh.',
    relativeCost: 'LOW',
    relativeStrength: 'FAST',
    freeTier: true,
    freeTierNote: 'Có thể dùng bằng Free tier Groq theo hạn mức của tài khoản.',
    inputPricePerMillion: 0.075,
    outputPricePerMillion: 0.30,
    contextWindow: 131_072,
    maxOutputTokens: 65_536,
    status: 'STABLE',
    recommended: true,
    sourceUrl: 'https://console.groq.com/docs/models',
  },
  {
    id: 'openai/gpt-oss-120b',
    provider: 'GROQ',
    name: 'GPT-OSS 120B',
    optionLabel: 'mạnh hơn · giá tốt',
    description: 'Model lớn hơn cho nhân vật cần lập luận, phản biện và bám chỉ dẫn tốt hơn.',
    recommendation: 'Chọn khi chất lượng quan trọng hơn tốc độ và lượng token tiêu thụ.',
    relativeCost: 'MEDIUM',
    relativeStrength: 'STRONG',
    freeTier: true,
    freeTierNote: 'Có thể dùng bằng Free tier Groq theo hạn mức của tài khoản.',
    inputPricePerMillion: 0.15,
    outputPricePerMillion: 0.60,
    contextWindow: 131_072,
    maxOutputTokens: 65_536,
    status: 'STABLE',
    recommended: false,
    sourceUrl: 'https://console.groq.com/docs/models',
  },
  {
    id: 'qwen/qwen3.6-27b',
    provider: 'GROQ',
    name: 'Qwen 3.6 27B',
    optionLabel: 'đa ngôn ngữ tốt · giá cao hơn',
    description: 'Lựa chọn giàu sắc thái cho hội thoại đa ngôn ngữ và các nhân vật cần suy luận kỹ.',
    recommendation: 'Hợp với nhân vật ưu tiên sắc thái; tránh dùng cho mọi AI nếu muốn tiết kiệm.',
    relativeCost: 'HIGH',
    relativeStrength: 'STRONG',
    freeTier: true,
    freeTierNote: 'Có thể dùng bằng Free tier Groq theo hạn mức và quyền truy cập model.',
    inputPricePerMillion: 0.60,
    outputPricePerMillion: 3.00,
    contextWindow: 131_072,
    maxOutputTokens: 16_384,
    status: 'PREVIEW',
    recommended: false,
    sourceUrl: 'https://console.groq.com/docs/model/qwen/qwen3.6-27b',
  },
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'GOOGLE',
    name: 'Gemini 3.5 Flash-Lite',
    optionLabel: 'rẻ nhất · nhanh',
    description: 'Model GA có độ trễ thấp, tối ưu cho lượng request lớn, dịch thuật và tác vụ đơn giản.',
    recommendation: 'Nên dùng mặc định cho nhóm chat Free tier và các nhân vật phản hồi thường xuyên.',
    relativeCost: 'LOW',
    relativeStrength: 'FAST',
    freeTier: true,
    freeTierNote: 'Input và output miễn phí trong Free tier, giới hạn thực tế phụ thuộc project.',
    inputPricePerMillion: 0.30,
    outputPricePerMillion: 2.50,
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    status: 'STABLE',
    recommended: true,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite',
  },
  {
    id: 'gemini-3.7-flash',
    provider: 'GOOGLE',
    name: 'Gemini 3.7 Flash',
    optionLabel: 'mạnh nhất · suy luận tốt',
    description: 'Flash mạnh nhất hiện tại của Google cho suy luận đa bước, bám chỉ dẫn và tác vụ đa phương thức.',
    recommendation: 'Chọn cho nhân vật điều phối, cố vấn hoặc phản biện quan trọng.',
    relativeCost: 'HIGH',
    relativeStrength: 'STRONG',
    freeTier: true,
    freeTierNote: 'Input và output miễn phí trong Free tier, giới hạn thực tế phụ thuộc project.',
    inputPricePerMillion: 0.75,
    outputPricePerMillion: 3.75,
    priceNote: 'Giá paid tier ưu đãi đến hết 31/12/2026; sau đó dự kiến là $1.50 input / $7.50 output.',
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    status: 'STABLE',
    recommended: false,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/latest-model',
  },
]

export const MODEL_CATALOG_SOURCES = [
  { provider: 'GROQ' as const, label: 'Groq Supported Models', url: 'https://console.groq.com/docs/models' },
  { provider: 'GROQ' as const, label: 'Groq Model Deprecations', url: 'https://console.groq.com/docs/deprecations' },
  { provider: 'GOOGLE' as const, label: 'Gemini Models', url: 'https://ai.google.dev/gemini-api/docs/models' },
  { provider: 'GOOGLE' as const, label: 'Gemini API Pricing', url: 'https://ai.google.dev/gemini-api/docs/pricing' },
]

export function isModelProvider(provider: string): provider is ModelProvider {
  return provider === 'GROQ' || provider === 'GOOGLE'
}

export function isCatalogModel(provider: ModelProvider, modelId: string) {
  return MODEL_CATALOG.some((model) => model.provider === provider && model.id === modelId)
}
