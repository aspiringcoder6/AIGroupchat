import { ApiError as GoogleApiError, GoogleGenAI } from '@google/genai'
import { GROQ_DEFAULT_MODEL } from '../llm/groq.js'
import { DEFAULT_MODEL_BY_PROVIDER } from '../llm/model-catalog.js'

export type CredentialHealthStatus =
  | 'READY_FREE_TIER'
  | 'VALID'
  | 'INVALID'
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMITED'
  | 'MODEL_UNAVAILABLE'
  | 'TEMPORARY_ERROR'

export interface CredentialQuota {
  requestLimit?: number
  remainingRequests?: number
  tokenLimit?: number
  remainingTokens?: number
  resetRequests?: string
  resetTokens?: string
}

export interface CredentialHealth {
  provider: 'GROQ' | 'GOOGLE'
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
  quota?: CredentialQuota
}

const GOOGLE_FREE_PROBE_MODEL = DEFAULT_MODEL_BY_PROVIDER.GOOGLE
const GROQ_API_BASE_URL = 'https://api.groq.com/openai/v1'

function result(input: Omit<CredentialHealth, 'checkedAt'>): CredentialHealth {
  return { ...input, checkedAt: new Date().toISOString() }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function isQuotaError(message: string) {
  return /credit_balance_exhausted|insufficient_quota|spend_limit|quota[_ -]?exceeded|daily|per.?day|rpd|tpd/i.test(message)
}

function isRateLimitError(message: string) {
  return /rate[_ -]?limit[_ -]?exceeded|requests per minute|tokens per minute|per.?minute|rpm|tpm/i.test(message)
}

function optionalNumber(value: string | null) {
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function groqQuota(headers: Headers): CredentialQuota | undefined {
  const quota: CredentialQuota = {
    requestLimit: optionalNumber(headers.get('x-ratelimit-limit-requests')),
    remainingRequests: optionalNumber(headers.get('x-ratelimit-remaining-requests')),
    tokenLimit: optionalNumber(headers.get('x-ratelimit-limit-tokens')),
    remainingTokens: optionalNumber(headers.get('x-ratelimit-remaining-tokens')),
    resetRequests: headers.get('x-ratelimit-reset-requests') ?? undefined,
    resetTokens: headers.get('x-ratelimit-reset-tokens') ?? undefined,
  }
  return Object.values(quota).some((value) => value !== undefined) ? quota : undefined
}

function groqErrorResult(status: number | undefined, message: string, activeProbe: boolean, quota?: CredentialQuota): CredentialHealth {
  const base = {
    provider: 'GROQ' as const,
    model: GROQ_DEFAULT_MODEL,
    checkMode: activeProbe ? 'FREE_TIER_PROBE' as const : 'AUTH_ONLY' as const,
    consumesQuota: activeProbe,
    quota,
  }

  if (status === 401 || status === 403 || /invalid.*api.?key|authentication/i.test(message)) {
    return result({
      ...base, status: 'INVALID', valid: false, usable: false,
      message: 'Khóa Groq không hợp lệ hoặc không có quyền truy cập.',
      detail: 'Hãy tạo API key mới trong Groq Console rồi lưu và kiểm tra lại.',
      dashboardUrl: 'https://console.groq.com/keys',
    })
  }

  if (status === 404 || /model.*(?:not found|not supported|unavailable)/i.test(message)) {
    return result({
      ...base, status: 'MODEL_UNAVAILABLE', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng model kiểm tra hiện không khả dụng.',
      detail: `Model thử là ${GROQ_DEFAULT_MODEL}. Groq có thể thay đổi danh sách model được cấp theo tài khoản.`,
      dashboardUrl: 'https://console.groq.com/docs/models',
    })
  }

  if (status === 429 && isQuotaError(message)) {
    return result({
      ...base, status: 'QUOTA_EXHAUSTED', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng quota miễn phí hiện đã hết.',
      detail: 'Xem giới hạn theo ngày và thời điểm đặt lại trong Groq Console.',
      dashboardUrl: 'https://console.groq.com/settings/limits',
    })
  }

  if (status === 429 || isRateLimitError(message)) {
    return result({
      ...base, status: 'RATE_LIMITED', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng đang chạm giới hạn tốc độ.',
      detail: 'Chờ đến khi bộ đếm request hoặc token được đặt lại rồi thử tiếp.',
      dashboardUrl: 'https://console.groq.com/settings/limits',
    })
  }

  return result({
    ...base, status: 'TEMPORARY_ERROR', valid: null, usable: null,
    message: 'Chưa thể kết nối tới Groq để kiểm tra.',
    detail: 'Có thể là lỗi mạng hoặc dịch vụ tạm thời. Khóa chưa bị đánh dấu là không hợp lệ.',
    dashboardUrl: 'https://status.groq.com/',
  })
}

async function readGroqError(response: Response) {
  const payload = await response.json().catch(() => null) as { error?: { message?: string; code?: string } } | null
  return `${payload?.error?.code ?? ''} ${payload?.error?.message ?? response.statusText}`.trim()
}

async function checkGroq(apiKey: string, activeProbe: boolean): Promise<CredentialHealth> {
  try {
    const response = await fetch(
      activeProbe ? `${GROQ_API_BASE_URL}/chat/completions` : `${GROQ_API_BASE_URL}/models`,
      {
        method: activeProbe ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(activeProbe ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(activeProbe ? {
          body: JSON.stringify({
            model: GROQ_DEFAULT_MODEL,
            messages: [{ role: 'user', content: 'Chỉ trả lời: OK' }],
            max_completion_tokens: 8,
            temperature: 0,
          }),
        } : {}),
        signal: AbortSignal.timeout(12_000),
      },
    )
    const quota = groqQuota(response.headers)

    if (!response.ok) {
      return groqErrorResult(response.status, await readGroqError(response), activeProbe, quota)
    }

    if (!activeProbe) {
      return result({
        provider: 'GROQ', status: 'VALID', valid: true, usable: null,
        model: GROQ_DEFAULT_MODEL,
        message: 'Khóa Groq hợp lệ.',
        detail: 'Phép kiểm tra chỉ xác thực khóa; bật kiểm tra Free tier để xác nhận model còn quota tạo nội dung.',
        checkMode: 'AUTH_ONLY', consumesQuota: false,
        dashboardUrl: 'https://console.groq.com/settings/limits', quota,
      })
    }

    return result({
      provider: 'GROQ', status: 'READY_FREE_TIER', valid: true, usable: true,
      model: GROQ_DEFAULT_MODEL,
      message: 'Khóa hợp lệ và quota Groq đang dùng được.',
      detail: 'Đã thử thành công bằng GPT-OSS 20B. Lần kiểm tra này dùng 1 request trong quota hiện có.',
      checkMode: 'FREE_TIER_PROBE', consumesQuota: true,
      dashboardUrl: 'https://console.groq.com/settings/limits', quota,
    })
  } catch (error) {
    return groqErrorResult(undefined, errorMessage(error), activeProbe)
  }
}

function googleErrorResult(error: unknown, activeProbe: boolean): CredentialHealth {
  const message = errorMessage(error)
  const status = error instanceof GoogleApiError ? error.status : undefined
  const base = {
    provider: 'GOOGLE' as const,
    model: GOOGLE_FREE_PROBE_MODEL,
    checkMode: activeProbe ? 'FREE_TIER_PROBE' as const : 'AUTH_ONLY' as const,
    consumesQuota: activeProbe,
  }

  if (status === 401 || status === 403 || /api.?key.?invalid|api key not valid|permission.?denied/i.test(message)) {
    return result({
      ...base, status: 'INVALID', valid: false, usable: false,
      message: 'Khóa Google AI không hợp lệ hoặc bị chặn quyền truy cập.',
      detail: 'Hãy dùng auth key mới từ Google AI Studio.',
      dashboardUrl: 'https://aistudio.google.com/app/apikey',
    })
  }

  if (status === 404 || /model.*(?:not found|not supported|unavailable)/i.test(message)) {
    return result({
      ...base, status: 'MODEL_UNAVAILABLE', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng model kiểm tra không khả dụng trong project này.',
      detail: `Model thử là ${GOOGLE_FREE_PROBE_MODEL}. Hãy xem danh sách model được cấp trong AI Studio.`,
      dashboardUrl: 'https://aistudio.google.com/',
    })
  }

  if (status === 429 && isRateLimitError(message)) {
    return result({
      ...base, status: 'RATE_LIMITED', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng đang chạm giới hạn tốc độ.',
      detail: 'Chờ một chút rồi thử lại; giới hạn Gemini được tính theo project, không theo từng API key.',
      dashboardUrl: 'https://aistudio.google.com/rate-limit',
    })
  }

  if (status === 429 && isQuotaError(message)) {
    return result({
      ...base, status: 'QUOTA_EXHAUSTED', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng quota miễn phí hiện đã hết.',
      detail: 'Quota theo ngày được tính theo project và đặt lại lúc nửa đêm theo giờ Pacific.',
      dashboardUrl: 'https://aistudio.google.com/rate-limit',
    })
  }

  if (status === 429) {
    return result({
      ...base, status: 'QUOTA_EXHAUSTED', valid: true, usable: false,
      message: 'Khóa hợp lệ nhưng Gemini từ chối vì giới hạn quota.',
      detail: 'Mở AI Studio để phân biệt giới hạn theo phút và quota theo ngày của project.',
      dashboardUrl: 'https://aistudio.google.com/rate-limit',
    })
  }

  return result({
    ...base, status: 'TEMPORARY_ERROR', valid: null, usable: null,
    message: 'Chưa thể kết nối tới Google AI để kiểm tra.',
    detail: 'Có thể là lỗi mạng hoặc dịch vụ tạm thời. Khóa chưa bị đánh dấu là không hợp lệ.',
    dashboardUrl: 'https://status.cloud.google.com/',
  })
}

async function checkGoogle(apiKey: string, activeProbe: boolean): Promise<CredentialHealth> {
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: 12_000, retryOptions: { attempts: 1 } },
  })

  try {
    await client.models.countTokens({
      model: GOOGLE_FREE_PROBE_MODEL,
      contents: 'kiem-tra-khoa',
    })

    if (!activeProbe) {
      return result({
        provider: 'GOOGLE', status: 'VALID', valid: true, usable: null,
        model: GOOGLE_FREE_PROBE_MODEL,
        message: 'Khóa Google AI hợp lệ.',
        detail: 'Phép đếm token miễn phí xác thực được khóa, nhưng không cho biết quota tạo nội dung còn lại.',
        checkMode: 'AUTH_ONLY', consumesQuota: false,
        dashboardUrl: 'https://aistudio.google.com/rate-limit',
      })
    }

    await client.models.generateContent({
      model: GOOGLE_FREE_PROBE_MODEL,
      contents: 'Chỉ trả lời: OK',
      config: { maxOutputTokens: 8 },
    })

    return result({
      provider: 'GOOGLE', status: 'READY_FREE_TIER', valid: true, usable: true,
      model: GOOGLE_FREE_PROBE_MODEL,
      message: 'Khóa hợp lệ và Free tier đang dùng được.',
      detail: 'Đã thử thành công bằng Gemini 3.1 Flash-Lite. Lần kiểm tra này dùng 1 request trong quota miễn phí.',
      checkMode: 'FREE_TIER_PROBE', consumesQuota: true,
      dashboardUrl: 'https://aistudio.google.com/rate-limit',
    })
  } catch (error) {
    return googleErrorResult(error, activeProbe)
  }
}

export async function checkApiCredential(
  provider: 'GROQ' | 'GOOGLE',
  apiKey: string,
  activeProbe: boolean,
) {
  return provider === 'GROQ' ? checkGroq(apiKey, activeProbe) : checkGoogle(apiKey, activeProbe)
}
