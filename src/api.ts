const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

export type ApiProvider = 'GROQ' | 'GOOGLE'
export type OrchestrationMode = 'MANUAL' | 'NATURAL' | 'ROUND_ROBIN' | 'MODERATOR'
export type ChatReplyStyle = 'COMPACT' | 'NATURAL' | 'QUICK' | 'DETAILED'

export interface ApiModelOption {
  id: string
  provider: ApiProvider
  name: string
  optionLabel: string
  description: string
  recommendation: string
  relativeCost: 'LOW' | 'MEDIUM' | 'HIGH'
  relativeStrength: 'FAST' | 'BALANCED' | 'STRONG'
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

export interface ApiModelCatalog {
  data: ApiModelOption[]
  meta: {
    reviewedAt: string
    priceUnit: string
    priceContext: string
    sources: Array<{ provider: ApiProvider; label: string; url: string }>
  }
}

export type CredentialHealthStatus =
  | 'READY_FREE_TIER'
  | 'VALID'
  | 'INVALID'
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMITED'
  | 'MODEL_UNAVAILABLE'
  | 'TEMPORARY_ERROR'

export interface ApiCredentialHealth {
  provider: ApiProvider
  status: CredentialHealthStatus
  valid: boolean | null
  usable: boolean | null
  model: string
  message: string
  detail: string
  checkedAt: string
  checkMode: 'AUTH_ONLY' | 'FREE_TIER_PROBE'
  consumesQuota: boolean
  dashboardUrl: string
  quota?: {
    requestLimit?: number
    remainingRequests?: number
    tokenLimit?: number
    remainingTokens?: number
    resetRequests?: string
    resetTokens?: string
  }
}

export interface ApiUser {
  id: string
  email: string
  displayName: string
  avatarUrl?: string | null
  bio?: string | null
  locale: string
  timezone: string
  apiCredentials?: Array<{
    id: string
    provider: ApiProvider
    label?: string | null
    keyHint: string
    isActive: boolean
    lastVerifiedAt?: string | null
  }>
}

export interface ApiCharacter {
  id: string
  name: string
  initials: string
  role: string
  description?: string | null
  systemPrompt: string
  greeting?: string | null
  avatarColor: string
  provider: ApiProvider
  model: string
  temperature: number
  topP: number
  maxOutputTokens: number
  _count?: { rooms: number; messages: number }
}

export interface CharacterInput {
  name: string
  role: string
  description?: string
  systemPrompt: string
  greeting?: string
  avatarColor: string
  provider: ApiProvider
  model: string
  temperature: number
  topP: number
  maxOutputTokens: number
}

export interface ApiMessage {
  id: string
  roomId: string
  authorUserId?: string | null
  authorCharacterId?: string | null
  parentId?: string | null
  content: string
  sequence: number
  createdAt: string
  metadata?: {
    runId?: string
    bubbleGroupId?: string
    partIndex?: number
    partCount?: number
    replyStyle?: ChatReplyStyle
    [key: string]: unknown
  } | null
  authorUser?: Pick<ApiUser, 'id' | 'displayName' | 'avatarUrl'> | null
  authorCharacter?: ApiCharacter | null
  parent?: {
    authorUser?: { displayName: string } | null
    authorCharacter?: { name: string } | null
  } | null
  reactions: Array<{ emoji: string; userId: string }>
}

export interface ApiRun {
  id: string
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'SKIPPED'
  character: Pick<ApiCharacter, 'id' | 'name' | 'initials' | 'avatarColor'>
}

export interface ApiRoomSummary {
  id: string
  name: string
  description?: string | null
  sharedContext?: string | null
  sharedRules?: string | null
  sharedKnowledge?: string | null
  orchestrationMode: OrchestrationMode
  allowAgentToAgent: boolean
  maxAgentTurns: number
  updatedAt: string
  characters: Array<{
    position: number
    replyWeight: number
    followUpChance: number
    replyStyle: ChatReplyStyle
    isActive: boolean
    character: ApiCharacter
  }>
  messages: ApiMessage[]
  _count: { messages: number; members: number }
}

export interface ApiRoom extends ApiRoomSummary {
  messages: ApiMessage[]
  runs: ApiRun[]
  memory?: {
    summary: string
    facts: unknown
    decisions: unknown
    openQuestions: unknown
    lastSummarizedSequence: number
    updatedAt: string
  } | null
}

interface ApiEnvelope<T> {
  data: T
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null
    throw new Error(body?.error?.message ?? `Yêu cầu thất bại (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  async getModels() {
    return request<ApiModelCatalog>('/api/models')
  },
  async bootstrap() {
    return (await request<ApiEnvelope<{ user: ApiUser | null }>>('/api/bootstrap')).data
  },
  async getUser(userId: string) {
    return (await request<ApiEnvelope<ApiUser>>(`/api/users/${userId}`)).data
  },
  async updateUser(userId: string, input: { displayName: string; bio?: string }) {
    return (await request<ApiEnvelope<ApiUser>>(`/api/users/${userId}`, {
      method: 'PATCH', body: JSON.stringify(input),
    })).data
  },
  async saveCredential(userId: string, provider: ApiProvider, apiKey: string) {
    return (await request<ApiEnvelope<{ keyHint: string }>>(`/api/users/${userId}/api-credentials/${provider}`, {
      method: 'PUT', body: JSON.stringify({ apiKey }),
    })).data
  },
  async checkCredential(userId: string, provider: ApiProvider, activeProbe = false) {
    return (await request<ApiEnvelope<ApiCredentialHealth>>(`/api/users/${userId}/api-credentials/${provider}/check`, {
      method: 'POST', body: JSON.stringify({ activeProbe }),
    })).data
  },
  async getCharacters(ownerId: string) {
    return (await request<ApiEnvelope<ApiCharacter[]>>(`/api/characters?ownerId=${ownerId}`)).data
  },
  async createCharacter(input: CharacterInput & { ownerId: string }) {
    return (await request<ApiEnvelope<ApiCharacter>>('/api/characters', {
      method: 'POST', body: JSON.stringify(input),
    })).data
  },
  async updateCharacter(characterId: string, ownerId: string, input: CharacterInput) {
    return (await request<ApiEnvelope<ApiCharacter>>(`/api/characters/${characterId}?ownerId=${ownerId}`, {
      method: 'PATCH', body: JSON.stringify(input),
    })).data
  },
  async deleteCharacter(characterId: string, ownerId: string) {
    await request<void>(`/api/characters/${characterId}?ownerId=${ownerId}`, { method: 'DELETE' })
  },
  async getRooms(userId: string) {
    return (await request<ApiEnvelope<ApiRoomSummary[]>>(`/api/rooms?userId=${userId}`)).data
  },
  async getRoom(roomId: string) {
    return (await request<ApiEnvelope<ApiRoom>>(`/api/rooms/${roomId}?limit=100`)).data
  },
  async createRoom(input: { ownerId: string; name: string; sharedContext?: string; characterIds: string[] }) {
    return (await request<ApiEnvelope<ApiRoom>>('/api/rooms', {
      method: 'POST', body: JSON.stringify(input),
    })).data
  },
  async deleteRoom(roomId: string, ownerId: string) {
    await request<void>(`/api/rooms/${roomId}?ownerId=${ownerId}`, { method: 'DELETE' })
  },
  async updateRoomSettings(roomId: string, input: {
    ownerId: string
    orchestrationMode?: OrchestrationMode
    allowAgentToAgent?: boolean
    maxAgentTurns?: number
    sharedContext?: string | null
    sharedRules?: string | null
    sharedKnowledge?: string | null
  }) {
    return (await request<ApiEnvelope<ApiRoom>>(`/api/rooms/${roomId}`, {
      method: 'PATCH', body: JSON.stringify(input),
    })).data
  },
  async updateRoomCharacter(roomId: string, characterId: string, input: { ownerId: string; replyWeight: number; followUpChance: number; replyStyle: ChatReplyStyle }) {
    return (await request<ApiEnvelope<ApiRoom['characters'][number]>>(`/api/rooms/${roomId}/characters/${characterId}`, {
      method: 'PATCH', body: JSON.stringify(input),
    })).data
  },
  async removeRoomCharacter(roomId: string, characterId: string, ownerId: string) {
    await request<void>(`/api/rooms/${roomId}/characters/${characterId}?ownerId=${ownerId}`, { method: 'DELETE' })
  },
  async sendMessage(roomId: string, input: { authorUserId: string; content: string }) {
    return (await request<ApiEnvelope<{
      message: ApiMessage
      orchestration: { runs: ApiRun[]; missingProviders: ApiProvider[] }
    }>>(`/api/rooms/${roomId}/messages`, {
      method: 'POST', body: JSON.stringify(input),
    })).data
  },
  async getNotifications(userId: string) {
    return (await request<ApiEnvelope<Array<{ id: string; title: string; body?: string; readAt?: string }>>>(`/api/notifications?userId=${userId}&unreadOnly=true`)).data
  },
}
