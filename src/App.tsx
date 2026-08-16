import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Ban,
  Bell,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Command,
  Copy,
  Ellipsis,
  ExternalLink,
  FileText,
  Image,
  KeyRound,
  LoaderCircle,
  Menu,
  MessageCircleMore,
  MessageSquarePlus,
  Mic,
  MoonStar,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Save,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UserRound,
  UsersRound,
  X,
  Zap,
} from 'lucide-react'
import { api, type ApiCharacter, type ApiCredentialHealth, type ApiMessage, type ApiModelCatalog, type ApiModelOption, type ApiProvider, type ApiRoom, type ApiRoomSummary, type ApiRun, type ApiUser, type ChatReplyStyle, type OrchestrationMode } from './api'
import { createCharacterFormTour, createOnboardingTour, createRoomSettingsTour, hasCompletedCharacterTour, hasCompletedOnboardingTour } from './onboarding-tour'

type Accent = 'emerald' | 'gold' | 'blue' | 'rose' | 'violet'
type Author = 'me' | string

interface Agent {
  id: string
  name: string
  role: string
  accent: Accent
  initials: string
  model: string
}

interface Chat {
  id: string
  name: string
  preview: string
  time: string
  unread?: number
  activeAgents: number
}

interface Message {
  id: string
  author: Author
  name: string
  time: string
  text: string
  accent: Accent
  initials?: string
  replyTo?: string
  reactions?: { emoji: string; count: number }[]
  continuation?: boolean
}

type ModalKind = 'group' | 'character' | 'settings' | null
type ViewMode = 'chat' | 'characters'
type MemberPanelView = 'members' | 'member-detail' | 'orchestration' | 'context'

type ModalPayload =
  | { kind: 'group'; name: string; context: string; characterIds: string[] }
  | { kind: 'character'; characterId?: string; name: string; role: string; description: string; systemPrompt: string; greeting: string; avatarColor: Accent; provider: ApiProvider; model: string; temperature: number; topP: number; maxOutputTokens: number }
  | { kind: 'settings'; displayName: string; bio: string; groqKey: string; googleKey: string }

function Avatar({ accent, initials, size = 'md', online = false }: { accent: Accent; initials: string; size?: 'sm' | 'md' | 'lg'; online?: boolean }) {
  return (
    <div className={`avatar avatar-${accent} avatar-${size}`} aria-label={`Ảnh đại diện ${initials}`}>
      <span>{initials}</span>
      {online && <i className="online-dot" />}
    </div>
  )
}

function CredentialHealthCard({ health }: { health: ApiCredentialHealth }) {
  const positive = health.status === 'READY_FREE_TIER' || health.status === 'VALID'
  const warning = health.status === 'RATE_LIMITED' || health.status === 'MODEL_UNAVAILABLE'
  const label = health.status === 'READY_FREE_TIER' ? 'Free tier dùng được'
    : health.status === 'VALID' ? 'Khóa hợp lệ'
      : health.status === 'INVALID' ? 'Khóa không hợp lệ'
        : health.status === 'QUOTA_EXHAUSTED' ? 'Đã hết quota'
          : health.status === 'RATE_LIMITED' ? 'Đang bị giới hạn'
            : health.status === 'MODEL_UNAVAILABLE' ? 'Model chưa khả dụng'
              : 'Chưa kiểm tra được'

  return <div className={`credential-health ${positive ? 'positive' : warning ? 'warning' : 'negative'}`}>
    <div className="credential-health-title">
      <span>{positive ? <ShieldCheck size={15} /> : <TriangleAlert size={15} />}</span>
      <strong>{label}</strong>
      <time>{new Date(health.checkedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time>
    </div>
    <p>{health.message}</p>
    <small>{health.detail}</small>
    <div className="credential-health-meta">
      <span>{health.model}</span>
      <span>{health.consumesQuota ? 'Phép thử dùng tối đa 1 request' : 'Không dùng token tạo nội dung'}</span>
      {health.quota?.remainingRequests !== undefined && <span>Còn {health.quota.remainingRequests.toLocaleString('vi-VN')}{health.quota.requestLimit !== undefined ? `/${health.quota.requestLimit.toLocaleString('vi-VN')}` : ''} request</span>}
      {health.quota?.remainingTokens !== undefined && <span>Còn {health.quota.remainingTokens.toLocaleString('vi-VN')}{health.quota.tokenLimit !== undefined ? `/${health.quota.tokenLimit.toLocaleString('vi-VN')}` : ''} token</span>}
      <a href={health.dashboardUrl} target="_blank" rel="noreferrer">Xem quota thật <ExternalLink size={11} /></a>
    </div>
  </div>
}

function modelPrice(value: number) {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: value < 0.1 ? 3 : 2, maximumFractionDigits: 3 })}`
}

function modelContext(tokens: number) {
  return tokens >= 1_000_000 ? `${(tokens / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M token` : `${Math.round(tokens / 1_000).toLocaleString('vi-VN')}K token`
}

function ModelOptionDetail({ model, reviewedAt }: { model: ApiModelOption; reviewedAt?: string }) {
  const costLabel = model.relativeCost === 'LOW' ? 'Chi phí thấp' : model.relativeCost === 'MEDIUM' ? 'Chi phí vừa' : 'Chi phí cao hơn'
  const strengthLabel = model.relativeStrength === 'FAST' ? 'Ưu tiên tốc độ' : model.relativeStrength === 'STRONG' ? 'Ưu tiên sức mạnh' : 'Cân bằng'

  return <div className="model-option-detail">
    <div className="model-option-heading">
      <span><strong>{model.name}</strong><code>{model.id}</code></span>
      <div>
        {model.recommended && <em className="model-badge recommended">Đề xuất</em>}
        {model.freeTier && <em className="model-badge free">Free tier</em>}
        {model.status === 'PREVIEW' && <em className="model-badge preview">Preview</em>}
      </div>
    </div>
    <p>{model.description}</p>
    <div className="model-metrics">
      <span><small>Mức tương đối</small><strong>{costLabel} · {strengthLabel}</strong></span>
      <span><small>Giá paid / 1M token</small><strong>{modelPrice(model.inputPricePerMillion)} vào · {modelPrice(model.outputPricePerMillion)} ra</strong></span>
      <span><small>Ngữ cảnh</small><strong>{modelContext(model.contextWindow)}</strong></span>
    </div>
    <div className="model-recommendation"><CircleHelp size={13} /><span>{model.recommendation}</span></div>
    <small className="model-free-note">{model.freeTierNote} Giá chỉ để so sánh khi chuyển sang paid tier.</small>
    {model.priceNote && <small className="model-price-note">{model.priceNote}</small>}
    <a href={model.sourceUrl} target="_blank" rel="noreferrer">Nguồn chính thức{reviewedAt ? ` · cập nhật ${new Date(`${reviewedAt}T00:00:00`).toLocaleDateString('vi-VN')}` : ''} <ExternalLink size={10} /></a>
  </div>
}

function Modal({ kind, agents, user, editingCharacter, modelCatalog, busy, error, onClose, onSubmit, onCheckCredential }: {
  kind: ModalKind
  agents: Agent[]
  user: ApiUser | null
  editingCharacter: ApiCharacter | null
  modelCatalog: ApiModelCatalog | null
  busy: boolean
  error: string | null
  onClose: () => void
  onSubmit: (payload: ModalPayload) => Promise<void>
  onCheckCredential: (provider: ApiProvider, pendingApiKey: string) => Promise<ApiCredentialHealth>
}) {
  const modelOptions = modelCatalog?.data ?? []
  const initialProvider = editingCharacter?.provider ?? 'GROQ'
  const initialModel = editingCharacter?.model
    ?? modelOptions.find((item) => item.provider === initialProvider && item.recommended)?.id
    ?? (initialProvider === 'GROQ' ? 'openai/gpt-oss-20b' : 'gemini-3.5-flash-lite')
  const [name, setName] = useState(editingCharacter?.name ?? '')
  const [context, setContext] = useState('')
  const [selectedAgents, setSelectedAgents] = useState(() => agents.map((agent) => agent.id))
  const [role, setRole] = useState(editingCharacter?.role ?? '')
  const [description, setDescription] = useState(editingCharacter?.description ?? '')
  const [systemPrompt, setSystemPrompt] = useState(editingCharacter?.systemPrompt ?? '')
  const [greeting, setGreeting] = useState(editingCharacter?.greeting ?? '')
  const [avatarColor, setAvatarColor] = useState<Accent>(toAccent(editingCharacter?.avatarColor))
  const [provider, setProvider] = useState<ApiProvider>(initialProvider)
  const [model, setModel] = useState(initialModel)
  const [temperature, setTemperature] = useState(editingCharacter?.temperature ?? 0.8)
  const [topP, setTopP] = useState(editingCharacter?.topP ?? 1)
  const [maxOutputTokens, setMaxOutputTokens] = useState(editingCharacter?.maxOutputTokens ?? 1200)
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [bio, setBio] = useState(user?.bio ?? '')
  const [groqKey, setGroqKey] = useState('')
  const [googleKey, setGoogleKey] = useState('')
  const [checkingProvider, setCheckingProvider] = useState<ApiProvider | null>(null)
  const [credentialChecks, setCredentialChecks] = useState<Partial<Record<ApiProvider, ApiCredentialHealth>>>({})
  const [credentialErrors, setCredentialErrors] = useState<Partial<Record<ApiProvider, string>>>({})
  const characterGuideRef = useRef<ReturnType<typeof createCharacterFormTour> | null>(null)
  const characterGuideTimerRef = useRef<number | null>(null)
  const providerModels = modelOptions.filter((item) => item.provider === provider)
  const selectedModel = modelOptions.find((item) => item.provider === provider && item.id === model)
  const isLegacyModel = Boolean(model && !selectedModel)

  const startCharacterGuide = useCallback(() => {
    if (kind !== 'character') return
    if (characterGuideTimerRef.current !== null) window.clearTimeout(characterGuideTimerRef.current)
    characterGuideRef.current?.destroy()
    characterGuideTimerRef.current = window.setTimeout(() => {
      characterGuideRef.current = createCharacterFormTour(() => {
        characterGuideRef.current = null
      })
      characterGuideRef.current.drive()
    }, 120)
  }, [kind])

  useEffect(() => {
    if (kind !== 'character' || hasCompletedCharacterTour()) return
    characterGuideTimerRef.current = window.setTimeout(startCharacterGuide, 520)
    return () => {
      if (characterGuideTimerRef.current !== null) window.clearTimeout(characterGuideTimerRef.current)
    }
  }, [kind, startCharacterGuide])

  useEffect(() => () => {
    if (characterGuideTimerRef.current !== null) window.clearTimeout(characterGuideTimerRef.current)
    characterGuideRef.current?.destroy()
  }, [])

  if (!kind) return null

  const selectProvider = (target: ApiProvider) => {
    if (target === provider) return
    setProvider(target)
    setModel(
      modelOptions.find((item) => item.provider === target && item.recommended)?.id
      ?? modelOptions.find((item) => item.provider === target)?.id
      ?? (target === 'GROQ' ? 'openai/gpt-oss-20b' : 'gemini-3.5-flash-lite'),
    )
  }

  const hasCredential = (target: ApiProvider) => Boolean(user?.apiCredentials?.some((item) => item.provider === target && item.isActive))

  const checkCredential = async (target: ApiProvider) => {
    const pendingApiKey = target === 'GROQ' ? groqKey : googleKey
    setCheckingProvider(target)
    setCredentialErrors((current) => ({ ...current, [target]: undefined }))
    try {
      const health = await onCheckCredential(target, pendingApiKey)
      setCredentialChecks((current) => ({ ...current, [target]: health }))
      if (pendingApiKey) {
        if (target === 'GROQ') setGroqKey('')
        else setGoogleKey('')
      }
    } catch (checkError) {
      setCredentialErrors((current) => ({
        ...current,
        [target]: checkError instanceof Error ? checkError.message : 'Không thể kiểm tra khóa API.',
      }))
    } finally {
      setCheckingProvider(null)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (kind === 'group') {
      await onSubmit({ kind, name: name.trim() || 'Nhóm trò chuyện mới', context, characterIds: selectedAgents })
    } else if (kind === 'character') {
      await onSubmit({ kind, characterId: editingCharacter?.id, name, role, description, systemPrompt, greeting, avatarColor, provider, model, temperature, topP, maxOutputTokens })
    } else {
      await onSubmit({ kind, displayName, bio, groqKey, googleKey })
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <span className="eyebrow">{kind === 'group' ? 'CUỘC TRÒ CHUYỆN MỚI' : kind === 'character' ? editingCharacter ? 'CHỈNH SỬA NHÂN VẬT' : 'XƯỞNG NHÂN VẬT' : 'TÀI KHOẢN CỦA BẠN'}</span>
            <h2>{kind === 'group' ? 'Tạo một bàn tròn' : kind === 'character' ? editingCharacter ? `Chỉnh sửa ${editingCharacter.name}` : 'Tạo nhân vật AI' : 'Cài đặt cá nhân'}</h2>
          </div>
          <div className="modal-header-actions">
            {kind === 'character' && <button type="button" className="tour-help-button" data-tour="character-guide" onClick={startCharacterGuide}><CircleHelp size={14} /><span>Hướng dẫn</span></button>}
            <button type="button" className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></button>
          </div>
        </div>

        <form onSubmit={submit}>
          {kind === 'group' && <>
            <label className="field-label" htmlFor="group-name">Tên nhóm chat</label>
            <input id="group-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ví dụ: Nhóm đi chơi" autoFocus />
            <div className="field-row-title"><span>Chọn thành viên</span><small>{selectedAgents.length} đã chọn</small></div>
            <div className="agent-picker">
              {agents.map((agent) => {
                const selected = selectedAgents.includes(agent.id)
                return <button type="button" className={`agent-choice ${selected ? 'selected' : ''}`} key={agent.id} onClick={() => setSelectedAgents((current) => selected ? current.filter((id) => id !== agent.id) : [...current, agent.id])}>
                  <Avatar accent={agent.accent} initials={agent.initials} />
                  <span><strong>{agent.name}</strong><small>{agent.role}</small></span>
                  <i>{selected && <Check size={14} />}</i>
                </button>
              })}
            </div>
            <label className="field-label" htmlFor="group-context">Chủ đề hoặc bối cảnh <small>Không bắt buộc</small></label>
            <textarea id="group-context" className="text-input textarea" value={context} onChange={(event) => setContext(event.target.value)} placeholder="Các AI nên biết điều gì trước khi bắt đầu?" />
          </>}

          {kind === 'character' && <>
            <div className="character-intro">
              <div className="character-orb"><Sparkles size={24} /></div>
              <p>{editingCharacter ? 'Điều chỉnh cá tính, cách phản hồi và mô hình của nhân vật.' : 'Tạo một cá tính riêng, chọn cách nói chuyện và mô hình sẽ vận hành nhân vật.'}</p>
            </div>
            <label className="field-label" htmlFor="character-name">Tên nhân vật</label>
            <input id="character-name" className="text-input" data-tour="character-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ví dụ: Anh Hiếu đẹp trai" required autoFocus />
            <label className="field-label" htmlFor="character-role">Vai trò</label>
            <input id="character-role" className="text-input" data-tour="character-role" value={role} onChange={(event) => setRole(event.target.value)} placeholder="Ví dụ: Người cố vấn, đưa lời khuyên nhưng hay đùa" required />
            <label className="field-label" htmlFor="character-description">Mô tả ngắn <small>Hiển thị trong danh sách</small></label>
            <input id="character-description" className="text-input" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Một câu giới thiệu về nhân vật" />
            <label className="field-label" htmlFor="character-persona">Tính cách & cách phản hồi</label>
            <textarea id="character-persona" className="text-input textarea tall" data-tour="character-persona" value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} placeholder="Mô tả điều nhân vật tin tưởng, giọng điệu và cách họ tranh luận..." required />
            <label className="field-label" htmlFor="character-greeting">Lời chào <small>Không bắt buộc</small></label>
            <textarea id="character-greeting" className="text-input textarea" value={greeting} onChange={(event) => setGreeting(event.target.value)} placeholder="Câu nhân vật dùng khi bắt đầu trò chuyện" />
            <div className="field-label">Màu đại diện</div>
            <div className="accent-picker" data-tour="character-appearance">
              {(['emerald', 'gold', 'blue', 'rose', 'violet'] as Accent[]).map((accent) => <button key={accent} type="button" className={`accent-choice avatar-${accent} ${avatarColor === accent ? 'active' : ''}`} onClick={() => setAvatarColor(accent)} aria-label={`Chọn màu ${accent}`}>{avatarColor === accent && <Check size={13} />}</button>)}
            </div>
            <div className="provider-switch" data-tour="character-provider">
              <button type="button" className={provider === 'GROQ' ? 'active' : ''} onClick={() => selectProvider('GROQ')}>GroqCloud</button>
              <button type="button" className={provider === 'GOOGLE' ? 'active' : ''} onClick={() => selectProvider('GOOGLE')}>Google AI</button>
            </div>
            <label className="field-label" htmlFor="character-model">Chọn model <small>{providerModels.length} lựa chọn đã kiểm tra</small></label>
            <select id="character-model" className="text-input model-select" data-tour="character-model" value={model} onChange={(event) => setModel(event.target.value)} required>
              {isLegacyModel && <option value={model}>{model} (model cũ đang lưu)</option>}
              {providerModels.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.optionLabel})</option>)}
            </select>
            {selectedModel ? <ModelOptionDetail model={selectedModel} reviewedAt={modelCatalog?.meta.reviewedAt} /> : <div className="model-legacy-note">
              <TriangleAlert size={15} />
              <span><strong>Model cũ không còn trong danh sách đề xuất</strong><small>Bạn vẫn có thể giữ nguyên để không làm hỏng nhân vật, hoặc chọn model mới ở trên.</small></span>
            </div>}
            <div className="character-advanced-grid" data-tour="character-generation">
              <label><span>Độ sáng tạo</span><input className="text-input" type="number" min="0" max="2" step="0.05" value={temperature} onChange={(event) => setTemperature(Number(event.target.value))} /></label>
              <label><span>Top P</span><input className="text-input" type="number" min="0" max="1" step="0.05" value={topP} onChange={(event) => setTopP(Number(event.target.value))} /></label>
              <label><span>Token tối đa</span><input className="text-input" type="number" min="64" max="32768" step="64" value={maxOutputTokens} onChange={(event) => setMaxOutputTokens(Number(event.target.value))} /></label>
            </div>
          </>}

          {kind === 'settings' && <>
            <div className="profile-card">
              <Avatar accent="violet" initials="NM" size="lg" online />
              <div><strong>{user?.displayName ?? 'Người dùng'}</strong><span>{user?.email}</span></div>
              <button type="button" className="text-button"><Pencil size={14} /> Sửa</button>
            </div>
            <label className="field-label" htmlFor="display-name">Tên hiển thị</label>
            <input id="display-name" className="text-input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
            <label className="field-label" htmlFor="about">Giới thiệu bản thân cho các AI</label>
            <textarea id="about" className="text-input textarea" value={bio} onChange={(event) => setBio(event.target.value)} />
            <div className="api-key-heading"><KeyRound size={16} /><span><strong>Khóa API cá nhân</strong><small>Được mã hóa trước khi lưu</small></span></div>
            <div className="free-tier-note"><Zap size={15} /><span><strong>Ưu tiên dịch vụ có Free tier</strong><small>Groq chạy Qwen cho tiếng Việt; Gemini vẫn là lựa chọn miễn phí thứ hai. Mỗi lần kiểm tra dùng 1 request.</small></span></div>
            <label className="field-label" htmlFor="groq-key">GroqCloud <small><a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Lấy khóa miễn phí <ExternalLink size={9} /></a> · {user?.apiCredentials?.find((item) => item.provider === 'GROQ')?.keyHint ?? 'Chưa cấu hình'}</small></label>
            <input id="groq-key" className="text-input" type="password" value={groqKey} onChange={(event) => { setGroqKey(event.target.value); setCredentialChecks((current) => ({ ...current, GROQ: undefined })) }} placeholder="Dán khóa gsk_... hoặc để trống nếu không đổi" autoComplete="new-password" />
            <div className="api-check-row">
              <button type="button" onClick={() => void checkCredential('GROQ')} disabled={busy || checkingProvider !== null || (!groqKey.trim() && !hasCredential('GROQ'))}>
                {checkingProvider === 'GROQ' ? <LoaderCircle className="spin" size={14} /> : <Zap size={14} />}
                {checkingProvider === 'GROQ' ? 'Đang thử quota...' : 'Kiểm tra Free tier'}
              </button>
              <small>Dùng 1 request và đọc quota còn lại</small>
            </div>
            {credentialErrors.GROQ && <div className="credential-inline-error">{credentialErrors.GROQ}</div>}
            {credentialChecks.GROQ && <CredentialHealthCard health={credentialChecks.GROQ} />}
            <label className="field-label" htmlFor="google-key">Google AI Studio <small>{user?.apiCredentials?.find((item) => item.provider === 'GOOGLE')?.keyHint ?? 'Chưa cấu hình'}</small></label>
            <input id="google-key" className="text-input" type="password" value={googleKey} onChange={(event) => { setGoogleKey(event.target.value); setCredentialChecks((current) => ({ ...current, GOOGLE: undefined })) }} placeholder="Để trống nếu không thay đổi" autoComplete="new-password" />
            <div className="api-check-row">
              <button type="button" onClick={() => void checkCredential('GOOGLE')} disabled={busy || checkingProvider !== null || (!googleKey.trim() && !hasCredential('GOOGLE'))}>
                {checkingProvider === 'GOOGLE' ? <LoaderCircle className="spin" size={14} /> : <Zap size={14} />}
                {checkingProvider === 'GOOGLE' ? 'Đang thử quota...' : 'Kiểm tra Free tier'}
              </button>
              <small>Dùng 1 request miễn phí để thử quota</small>
            </div>
            {credentialErrors.GOOGLE && <div className="credential-inline-error">{credentialErrors.GOOGLE}</div>}
            {credentialChecks.GOOGLE && <CredentialHealthCard health={credentialChecks.GOOGLE} />}
            <a className="api-key-alert" href="https://ai.google.dev/gemini-api/docs/api-key" target="_blank" rel="noreferrer"><TriangleAlert size={14} /><span><strong>Lưu ý mới từ Google</strong><small>Standard key sẽ bị từ chối từ tháng 09/2026. Hãy dùng auth key tạo trong AI Studio.</small></span><ExternalLink size={12} /></a>
            <div className="settings-link"><span><MoonStar size={17} /><span><strong>Giao diện</strong><small>Tối — màu xanh rêu</small></span></span><ChevronRight size={17} /></div>
          </>}

          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions" data-tour={kind === 'character' ? 'character-save' : undefined}>
            <button type="button" className="button ghost" onClick={onClose} disabled={busy}>Hủy</button>
            <button className="button primary" type="submit" disabled={busy || (kind === 'group' && selectedAgents.length === 0)}>{busy ? 'Đang lưu...' : kind === 'group' ? 'Tạo nhóm chat' : kind === 'character' ? editingCharacter ? 'Lưu chỉnh sửa' : 'Lưu nhân vật' : 'Lưu thay đổi'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function Sidebar({ chats, activeChat, view, onSelect, onDelete, onManageCharacters, onModal, onHelp, open, onClose }: { chats: Chat[]; activeChat: string; view: ViewMode; onSelect: (id: string) => void; onDelete: (chat: Chat) => void; onManageCharacters: () => void; onModal: (kind: ModalKind) => void; onHelp: () => void; open: boolean; onClose: () => void }) {
  const [openChatMenu, setOpenChatMenu] = useState<string | null>(null)
  return <>
    <div className={`mobile-overlay ${open ? 'show' : ''}`} onClick={onClose} />
    <aside className={`sidebar ${open ? 'open' : ''}`} data-tour="sidebar">
      <div className="brand">
        <div className="brand-mark"><MessageCircleMore size={20} strokeWidth={2.2} /></div>
        <div className="brand-name"><strong>AI lọ mọ</strong><span>Những chuyện vô tri và nhiều hơn</span></div>
        <button className="icon-button sidebar-close" onClick={onClose} aria-label="Đóng menu"><X size={19} /></button>
      </div>

      <div className="sidebar-actions">
        <button className="new-chat" data-tour="create-chat" onClick={() => onModal('group')}><Plus size={18} /><span>Tạo nhóm chat</span><kbd>⌘ K</kbd></button>
        <button className="secondary-action" data-tour="create-character" onClick={() => onModal('character')}><Sparkles size={17} /><span>Tạo nhân vật AI</span></button>
      </div>

      <div className="chat-list-heading"><span>GẦN ĐÂY</span><button aria-label="Tùy chọn danh sách"><Ellipsis size={17} /></button></div>
      <nav className="chat-list" data-tour="recent-chats">
        {chats.map((chat) => (
          <div key={chat.id} className={`chat-item ${view === 'chat' && activeChat === chat.id ? 'active' : ''}`} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpenChatMenu(null) }}>
            <button className="chat-item-main" onClick={() => { setOpenChatMenu(null); onSelect(chat.id); onClose() }}>
              <span className="chat-icon"><UsersRound size={17} /></span>
              <span className="chat-copy"><strong>{chat.name}</strong><small>{chat.preview}</small></span>
              <span className="chat-meta"><small>{chat.time}</small>{chat.unread && <i>{chat.unread}</i>}</span>
            </button>
            <button className="chat-menu-trigger" onClick={() => setOpenChatMenu((current) => current === chat.id ? null : chat.id)} aria-label={`Tùy chọn cho ${chat.name}`} aria-expanded={openChatMenu === chat.id}><Ellipsis size={16} /></button>
            {openChatMenu === chat.id && <div className="chat-item-menu" role="menu">
              <button role="menuitem" onClick={() => { setOpenChatMenu(null); onDelete(chat) }}><Trash2 size={14} /> Xóa cuộc hội thoại</button>
            </div>}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button className={view === 'characters' ? 'active' : ''} onClick={() => { onManageCharacters(); onClose() }}><Bot size={17} /><span>Quản lý nhân vật</span></button>
        <button data-tour="settings" onClick={() => onModal('settings')}><Settings size={17} /><span>Cài đặt cá nhân</span></button>
        <button data-tour="help" onClick={onHelp}><CircleHelp size={17} /><span>Hướng dẫn sử dụng</span></button>
        <button className="usage-card" onClick={() => onModal('settings')}>
          <span><Zap size={15} fill="currentColor" /> Số credit còn thừa</span>
          <div><i style={{ width: '100%' }} /></div>
          <small>Mở cài đặt để kiểm tra API key</small>
        </button>
      </div>
    </aside>
  </>
}

function CharacterManager({ characters, search, onSearch, onCreate, onEdit, onDelete }: {
  characters: ApiCharacter[]
  search: string
  onSearch: (value: string) => void
  onCreate: () => void
  onEdit: (character: ApiCharacter) => void
  onDelete: (character: ApiCharacter) => void
}) {
  const normalizedSearch = search.trim().toLocaleLowerCase('vi')
  const visibleCharacters = normalizedSearch
    ? characters.filter((character) => `${character.name} ${character.role} ${character.description ?? ''} ${character.model}`.toLocaleLowerCase('vi').includes(normalizedSearch))
    : characters

  return <section className="character-manager">
    <div className="character-manager-heading">
      <div><span className="eyebrow">THƯ VIỆN NHÂN VẬT</span><h2>Cá tính tạo nên cuộc trò chuyện</h2><p>Chỉnh sửa vai trò, lời nhắc và model; hoặc xóa nhân vật khỏi các lượt chat tiếp theo.</p></div>
      <button className="button primary" onClick={onCreate}><Plus size={16} /> Tạo nhân vật</button>
    </div>
    <div className="character-manager-toolbar">
      <div><Search size={16} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Tìm theo tên, vai trò hoặc model..." aria-label="Tìm nhân vật" />{search && <button onClick={() => onSearch('')} aria-label="Xóa tìm kiếm"><X size={13} /></button>}</div>
      <span>{visibleCharacters.length} / {characters.length} nhân vật</span>
    </div>
    {visibleCharacters.length ? <div className="character-grid">
      {visibleCharacters.map((character) => <article className="character-card" key={character.id}>
        <div className="character-card-top">
          <Avatar accent={toAccent(character.avatarColor)} initials={character.initials} size="lg" online />
          <div><h3>{character.name}</h3><p>{character.role}</p></div>
          <span className={`provider-badge ${character.provider.toLowerCase()}`}>{character.provider === 'GROQ' ? 'Groq' : 'Google AI'}</span>
        </div>
        <p className="character-card-description">{character.description || character.systemPrompt}</p>
        <div className="character-card-model"><Bot size={13} /><span>{character.model}</span></div>
        <div className="character-card-stats">
          <span><strong>{character._count?.rooms ?? 0}</strong> nhóm chat</span>
          <span><strong>{character._count?.messages ?? 0}</strong> tin nhắn</span>
          <span><strong>{character.temperature}</strong> sáng tạo</span>
        </div>
        <div className="character-card-actions">
          <button onClick={() => onEdit(character)}><Pencil size={14} /> Chỉnh sửa</button>
          <button className="danger" onClick={() => onDelete(character)}><Trash2 size={14} /> Xóa</button>
        </div>
      </article>)}
    </div> : <div className="character-manager-empty"><Bot size={30} /><strong>{search ? 'Không tìm thấy nhân vật' : 'Bạn chưa có nhân vật AI'}</strong><span>{search ? 'Hãy thử từ khóa khác.' : 'Tạo nhân vật đầu tiên để bắt đầu một nhóm chat.'}</span>{!search && <button className="button primary" onClick={onCreate}><Plus size={15} /> Tạo nhân vật</button>}</div>}
  </section>
}

function DeleteCharacterDialog({ character, busy, error, onCancel, onConfirm }: {
  character: ApiCharacter | null
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!character) return null
  return <div className="modal-backdrop" onMouseDown={onCancel}>
    <section className="delete-dialog" onMouseDown={(event) => event.stopPropagation()} role="alertdialog" aria-modal="true" aria-labelledby="delete-character-title">
      <div className="delete-dialog-icon"><Trash2 size={20} /></div>
      <div><span className="eyebrow">XÓA NHÂN VẬT</span><h2 id="delete-character-title">Xóa “{character.name}”?</h2></div>
      <p>Nhân vật sẽ ngừng tham gia mọi nhóm chat. Tin nhắn và lịch sử cũ vẫn được giữ lại để cuộc trò chuyện không bị mất ngữ cảnh.</p>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button className="button ghost" onClick={onCancel} disabled={busy}>Giữ lại</button>
        <button className="button danger-button" onClick={onConfirm} disabled={busy}>{busy ? <><LoaderCircle className="spin" size={14} /> Đang xóa...</> : <><Trash2 size={14} /> Xóa nhân vật</>}</button>
      </div>
    </section>
  </div>
}

function DeleteRoomDialog({ chat, busy, error, onCancel, onConfirm }: {
  chat: Chat | null
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!chat) return null
  return <div className="modal-backdrop" onMouseDown={onCancel}>
    <section className="delete-dialog" onMouseDown={(event) => event.stopPropagation()} role="alertdialog" aria-modal="true" aria-labelledby="delete-room-title">
      <div className="delete-dialog-icon"><Trash2 size={20} /></div>
      <div><span className="eyebrow">XÓA CUỘC HỘI THOẠI</span><h2 id="delete-room-title">Xóa “{chat.name}”?</h2></div>
      <p>Cuộc hội thoại sẽ biến mất khỏi danh sách và các lượt AI đang chờ sẽ dừng lại. Lịch sử chưa bị xóa vĩnh viễn nên vẫn có thể khôi phục từ database.</p>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button className="button ghost" onClick={onCancel} disabled={busy}>Giữ lại</button>
        <button className="button danger-button" onClick={onConfirm} disabled={busy}>{busy ? <><LoaderCircle className="spin" size={14} /> Đang xóa...</> : <><Trash2 size={14} /> Xóa cuộc hội thoại</>}</button>
      </div>
    </section>
  </div>
}

const orchestrationOptions: Array<{ value: OrchestrationMode; label: string; description: string }> = [
  { value: 'NATURAL', label: 'Tự nhiên', description: 'Chọn AI theo tần suất; các AI khác có thể follow-up.' },
  { value: 'ROUND_ROBIN', label: 'Luân phiên', description: 'Đổi AI mở lời theo vòng để mọi người đều có lượt.' },
  { value: 'MANUAL', label: 'Chỉ định', description: 'Ưu tiên AI được nhắc tên và không tự tạo follow-up.' },
  { value: 'MODERATOR', label: 'Điều phối viên', description: 'AI có mức ưu tiên cao nhất mở lời, rồi mời các góc nhìn khác.' },
]

const replyStyleOptions: Array<{ value: ChatReplyStyle; label: string; description: string }> = [
  { value: 'COMPACT', label: 'Gọn', description: 'Một tin nhắn, đi thẳng vào ý chính.' },
  { value: 'NATURAL', label: 'Tự nhiên', description: 'Một đến ba tin nhắn theo nhịp nói.' },
  { value: 'QUICK', label: 'Chat nhanh', description: 'Nhiều tin nhắn ngắn như nhắn tin nhanh.' },
  { value: 'DETAILED', label: 'Chi tiết', description: 'Ít bong bóng hơn nhưng giải thích kỹ.' },
]

function replyStyleLabel(style?: ChatReplyStyle) {
  return replyStyleOptions.find((option) => option.value === style)?.label ?? 'Tự nhiên'
}

function orchestrationLabel(mode?: OrchestrationMode) {
  return orchestrationOptions.find((option) => option.value === mode)?.label ?? 'Tự nhiên'
}

function RoomControlPanel({ room, open, onClose, onCreateCharacter, onUpdateMember, onRemoveMember, onUpdateRoom }: {
  room: ApiRoom | null
  open: boolean
  onClose: () => void
  onCreateCharacter: () => void
  onUpdateMember: (characterId: string, replyWeight: number, followUpChance: number, replyStyle: ChatReplyStyle) => Promise<void>
  onRemoveMember: (characterId: string) => Promise<void>
  onUpdateRoom: (input: { orchestrationMode?: OrchestrationMode; allowAgentToAgent?: boolean; maxAgentTurns?: number; sharedContext?: string | null; sharedRules?: string | null; sharedKnowledge?: string | null }) => Promise<void>
}) {
  const [panelView, setPanelView] = useState<MemberPanelView>('members')
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null)
  const [replyPercent, setReplyPercent] = useState(100)
  const [followUpPercent, setFollowUpPercent] = useState(45)
  const [replyStyle, setReplyStyle] = useState<ChatReplyStyle>('NATURAL')
  const [mode, setMode] = useState<OrchestrationMode>(room?.orchestrationMode ?? 'NATURAL')
  const [allowFollowUps, setAllowFollowUps] = useState(room?.allowAgentToAgent ?? true)
  const [maxTurns, setMaxTurns] = useState(room?.maxAgentTurns ?? 4)
  const [sharedContext, setSharedContext] = useState(room?.sharedContext ?? '')
  const [sharedRules, setSharedRules] = useState(room?.sharedRules ?? '')
  const [sharedKnowledge, setSharedKnowledge] = useState(room?.sharedKnowledge ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const roomGuideRef = useRef<ReturnType<typeof createRoomSettingsTour> | null>(null)
  const roomGuideTimerRef = useRef<number | null>(null)

  const selectedMembership = room?.characters.find((item) => item.character.id === selectedCharacterId)
  const contextCount = [room?.sharedContext, room?.sharedRules, room?.sharedKnowledge].filter(Boolean).length

  const openMemberDetail = (membership: ApiRoom['characters'][number]) => {
    setSelectedCharacterId(membership.character.id)
    setReplyPercent(Math.round(membership.replyWeight * 100))
    setFollowUpPercent(Math.round(membership.followUpChance * 100))
    setReplyStyle(membership.replyStyle ?? 'NATURAL')
    setConfirmRemove(false)
    setError(null)
    setPanelView('member-detail')
  }

  const runAction = async (action: () => Promise<void>, after?: () => void) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      after?.()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Không thể lưu thay đổi.')
    } finally {
      setBusy(false)
    }
  }

  const showMembers = () => {
    setPanelView('members')
    setSelectedCharacterId(null)
    setConfirmRemove(false)
    setError(null)
  }

  const showOrchestration = () => {
    setMode(room?.orchestrationMode ?? 'NATURAL')
    setAllowFollowUps(room?.allowAgentToAgent ?? true)
    setMaxTurns(room?.maxAgentTurns ?? 4)
    setError(null)
    setPanelView('orchestration')
  }

  const showContext = () => {
    setSharedContext(room?.sharedContext ?? '')
    setSharedRules(room?.sharedRules ?? '')
    setSharedKnowledge(room?.sharedKnowledge ?? '')
    setError(null)
    setPanelView('context')
  }

  const openFirstMember = () => {
    const firstMembership = room?.characters[0]
    if (firstMembership) openMemberDetail(firstMembership)
  }

  const startRoomGuide = () => {
    if (roomGuideTimerRef.current !== null) window.clearTimeout(roomGuideTimerRef.current)
    roomGuideRef.current?.destroy()
    showMembers()
    roomGuideTimerRef.current = window.setTimeout(() => {
      roomGuideRef.current = createRoomSettingsTour({
        openFirstMember,
        showMembers,
        showOrchestration,
        showContext,
        onDestroyed: () => {
          roomGuideRef.current = null
          showMembers()
        },
      })
      roomGuideRef.current.drive()
    }, 180)
  }

  useEffect(() => () => {
    if (roomGuideTimerRef.current !== null) window.clearTimeout(roomGuideTimerRef.current)
    roomGuideRef.current?.destroy()
  }, [])

  return <aside className={`member-panel ${open ? 'open' : ''}`} data-tour="room-panel">
    <div className="member-panel-header">
      <div className="panel-title-wrap">
        {panelView !== 'members' && <button className="panel-back" onClick={showMembers} aria-label="Quay lại danh sách thành viên"><ArrowLeft size={16} /></button>}
        <div><span className="eyebrow">{panelView === 'members' ? 'THÀNH VIÊN' : panelView === 'member-detail' ? 'CHI TIẾT AI' : panelView === 'orchestration' ? 'ĐIỀU PHỐI' : 'NGỮ CẢNH CHUNG'}</span><h3>{panelView === 'members' ? 'Group AI' : panelView === 'member-detail' ? selectedMembership?.character.name ?? 'Nhân vật' : panelView === 'orchestration' ? 'Nhịp cuộc trò chuyện' : 'Luật & kiến thức'}</h3></div>
      </div>
      <div className="panel-header-actions">
        <button className="tour-help-button compact" data-tour="room-guide" onClick={startRoomGuide}><CircleHelp size={14} /><span>Hướng dẫn</span></button>
        <button className="icon-button" onClick={onClose} aria-label="Đóng panel"><X size={17} /></button>
      </div>
    </div>

    {panelView === 'members' && <>
      <p className="member-note">Mỗi nhân vật có góc nhìn và phong cách phản hồi riêng.</p>
      <div className="member-list" data-tour="room-members">
        {room?.characters.map((membership) => {
          const agent = toAgent(membership.character)
          const muted = membership.replyWeight <= 0
          return <button className={`member-card ${muted ? 'muted' : ''}`} data-tour="room-member" key={agent.id} onClick={() => openMemberDetail(membership)}>
            <Avatar accent={agent.accent} initials={agent.initials} online={!muted} />
            <span className="member-card-copy"><strong>{agent.name}</strong><span>{agent.role}</span><small>{muted ? 'Đang cấm chat' : `${Math.round(membership.replyWeight * 100)}% trả lời · ${replyStyleLabel(membership.replyStyle)}`}</small></span>
            <Ellipsis size={16} />
          </button>
        })}
      </div>
      <button className="add-member" onClick={onCreateCharacter}><Plus size={16} /> Tạo nhân vật mới</button>
      <div className="group-controls">
        <button data-tour="orchestration-entry" onClick={showOrchestration}><SlidersHorizontal size={16} /><span><strong>Điều phối cuộc trò chuyện</strong><small>{orchestrationLabel(room?.orchestrationMode)} · {room?.allowAgentToAgent ? 'AI chủ động' : 'Không follow-up'}</small></span><ChevronRight size={16} /></button>
        <button data-tour="context-entry" onClick={showContext}><FileText size={16} /><span><strong>Ngữ cảnh chung</strong><small>{contextCount ? `${contextCount} mục đã thêm` : 'Chưa có nội dung'}</small></span><ChevronRight size={16} /></button>
      </div>
    </>}

    {panelView === 'member-detail' && selectedMembership && <div className="member-detail-view">
      <div className="member-detail-profile"><Avatar accent={toAccent(selectedMembership.character.avatarColor)} initials={selectedMembership.character.initials} size="lg" online={replyPercent > 0} /><div><strong>{selectedMembership.character.name}</strong><span>{selectedMembership.character.role}</span><small>{selectedMembership.character.model}</small></div></div>
      <div className={`member-status-note ${replyPercent === 0 ? 'muted' : ''}`}>{replyPercent === 0 ? <Ban size={14} /> : <MessageCircleMore size={14} />}<span><strong>{replyPercent === 0 ? 'Đang cấm chat' : 'Có thể tham gia trả lời'}</strong><small>{replyPercent === 0 ? 'AI chỉ được dùng làm phương án cuối nếu tất cả đều bị cấm.' : 'Tần suất cao hơn làm AI được chọn thường xuyên hơn.'}</small></span></div>
      <label className="frequency-control" data-tour="member-reply-frequency"><span><strong>Tần suất mở lời</strong><output>{replyPercent}%</output></span><input type="range" min="0" max="100" step="5" value={replyPercent} onChange={(event) => setReplyPercent(Number(event.target.value))} /><small>0% là cấm chat; 100% là ưu tiên cao.</small></label>
      <label className="frequency-control" data-tour="member-follow-up"><span><strong>Tần suất follow-up</strong><output>{followUpPercent}%</output></span><input type="range" min="0" max="100" step="5" value={followUpPercent} onChange={(event) => setFollowUpPercent(Number(event.target.value))} disabled={!room?.allowAgentToAgent || replyPercent === 0} /><small>Xác suất AI nói tiếp sau câu trả lời đầu tiên.</small></label>
      <div className="frequency-presets"><button onClick={() => { setReplyPercent(0); setFollowUpPercent(0) }}><Ban size={13} /> Cấm chat</button><button onClick={() => { setReplyPercent(100); setFollowUpPercent(75) }}><Zap size={13} /> Ưu tiên</button></div>
      <div className="reply-style-setting" data-tour="member-reply-style"><span><strong>Nhịp nhắn tin</strong><small>AI sẽ trả lời với tần suất như nào?</small></span><div className="reply-style-options">{replyStyleOptions.map((option) => <button key={option.value} className={replyStyle === option.value ? 'active' : ''} onClick={() => setReplyStyle(option.value)}><span>{replyStyle === option.value && <Check size={11} />}</span><div><strong>{option.label}</strong><small>{option.description}</small></div></button>)}</div></div>
      {error && <div className="form-error">{error}</div>}
      <button className="panel-save" data-tour="member-save" disabled={busy} onClick={() => void runAction(() => onUpdateMember(selectedMembership.character.id, replyPercent / 100, followUpPercent / 100, replyStyle))}>{busy ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />} Lưu cấu hình AI</button>
      {!confirmRemove ? <button className="remove-from-room" onClick={() => setConfirmRemove(true)}><Trash2 size={14} /> Gỡ khỏi cuộc hội thoại</button> : <div className="remove-confirm"><p>Gỡ {selectedMembership.character.name}? Tin nhắn cũ vẫn được giữ lại.</p><div><button onClick={() => setConfirmRemove(false)} disabled={busy}>Hủy</button><button disabled={busy} onClick={() => void runAction(() => onRemoveMember(selectedMembership.character.id), showMembers)}>Xác nhận gỡ</button></div></div>}
    </div>}

    {panelView === 'orchestration' && <div className="panel-form-view">
      <p className="member-note">Chọn cách AI giành lượt nói. Mọi chế độ đều bảo đảm ít nhất một AI được chọn nếu có API key hoạt động.</p>
      <div className="orchestration-options" data-tour="orchestration-modes">{orchestrationOptions.map((option) => <button key={option.value} className={mode === option.value ? 'active' : ''} onClick={() => setMode(option.value)}><span>{mode === option.value && <Check size={12} />}</span><div><strong>{option.label}</strong><small>{option.description}</small></div></button>)}</div>
      <label className="toggle-setting" data-tour="orchestration-followups"><span><strong>Cho phép AI follow-up</strong><small>AI có thể phản hồi trực tiếp ý kiến vừa xuất hiện.</small></span><input type="checkbox" checked={allowFollowUps} onChange={(event) => setAllowFollowUps(event.target.checked)} disabled={mode === 'MANUAL'} /></label>
      <label className="frequency-control" data-tour="orchestration-turns"><span><strong>Số lượt AI tối đa</strong><output>{Math.min(maxTurns, Math.max(1, room?.characters.length ?? 1))}</output></span><input type="range" min="1" max={Math.max(1, Math.min(20, room?.characters.length ?? 1))} value={Math.min(maxTurns, Math.max(1, room?.characters.length ?? 1))} onChange={(event) => setMaxTurns(Number(event.target.value))} disabled={!allowFollowUps || mode === 'MANUAL'} /><small>Giới hạn số AI có thể nói sau mỗi tin nhắn của bạn.</small></label>
      {error && <div className="form-error">{error}</div>}
      <button className="panel-save" data-tour="orchestration-save" disabled={busy} onClick={() => void runAction(() => onUpdateRoom({ orchestrationMode: mode, allowAgentToAgent: mode === 'MANUAL' ? false : allowFollowUps, maxAgentTurns: Math.min(maxTurns, Math.max(1, room?.characters.length ?? 1)) }), showMembers)}>{busy ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />} Lưu điều phối</button>
    </div>}

    {panelView === 'context' && <div className="panel-form-view">
      <p className="member-note">Nội dung ở đây được đưa vào lời nhắc của mọi AI trong nhóm.</p>
      <div className={`memory-status-card ${room?.memory?.summary ? 'ready' : ''}`} data-tour="context-memory"><Sparkles size={15} /><span><strong>Bộ nhớ tự động</strong><small>{room?.memory?.summary ? `Đã nén lịch sử đến tin #${room.memory.lastSummarizedSequence}` : 'Sẽ tự tạo khi phần lịch sử cũ đủ dài'}</small>{room?.memory?.summary && <p>{room.memory.summary}</p>}</span></div>
      <div data-tour="context-fields"><label className="panel-textarea"><span>Bối cảnh nhóm</span><textarea value={sharedContext} onChange={(event) => setSharedContext(event.target.value)} placeholder="Mục tiêu, chủ đề hoặc hoàn cảnh của cuộc trò chuyện..." /></label>
      <label className="panel-textarea"><span>Luật lệ chung</span><textarea value={sharedRules} onChange={(event) => setSharedRules(event.target.value)} placeholder={'Ví dụ:\n- Không công kích cá nhân\n- Nêu rõ lý do khi phản biện'} /></label>
      <label className="panel-textarea"><span><BookOpen size={13} /> Kiến thức chung</span><textarea value={sharedKnowledge} onChange={(event) => setSharedKnowledge(event.target.value)} placeholder="Thông tin, thuật ngữ hoặc dữ kiện mà mọi AI cần biết..." /></label></div>
      {error && <div className="form-error">{error}</div>}
      <button className="panel-save" data-tour="context-save" disabled={busy} onClick={() => void runAction(() => onUpdateRoom({ sharedContext: sharedContext.trim() || null, sharedRules: sharedRules.trim() || null, sharedKnowledge: sharedKnowledge.trim() || null }), showMembers)}>{busy ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />} Lưu ngữ cảnh</button>
    </div>}
  </aside>
}

function MessageItem({ message, agents, onReact }: { message: Message; agents: Agent[]; onReact: (id: string, emoji: string) => void }) {
  const agent = agents.find((item) => item.id === message.author)
  const isMe = message.author === 'me'
  return (
    <article className={`message ${isMe ? 'message-me' : ''} ${message.continuation ? 'message-continuation' : ''}`}>
      {!isMe && (message.continuation ? <span className="message-avatar-spacer" /> : <Avatar accent={message.accent} initials={message.initials ?? agent?.initials ?? 'AI'} size="md" online />)}
      <div className="message-main">
        {!message.continuation && <div className="message-info"><strong>{message.name}</strong>{!isMe && <span className="ai-badge">AI</span>}<time>{message.time}</time></div>}
        <div className={`message-bubble ${isMe ? 'own' : ''}`}>
          {message.replyTo && <div className="reply-line"><span>↳</span> Trả lời <strong>{message.replyTo}</strong></div>}
          <p>{message.text}</p>
          {!isMe && <div className="message-tools">
            <button onClick={() => onReact(message.id, '👍')} aria-label="Thích"><span>♡</span></button>
            <button aria-label="Sao chép"><Copy size={13} /></button>
            <button aria-label="Tùy chọn"><Ellipsis size={14} /></button>
          </div>}
        </div>
        {message.reactions && <div className="reactions">{message.reactions.map((reaction) => <button key={reaction.emoji} onClick={() => onReact(message.id, reaction.emoji)}>{reaction.emoji} <span>{reaction.count}</span></button>)}</div>}
      </div>
    </article>
  )
}

function toAccent(value?: string): Accent {
  return ['emerald', 'gold', 'blue', 'rose', 'violet'].includes(value ?? '') ? value as Accent : 'emerald'
}

function toAgent(character: ApiCharacter): Agent {
  return {
    id: character.id,
    name: character.name,
    role: character.role,
    accent: toAccent(character.avatarColor),
    initials: character.initials,
    model: character.model,
  }
}

function relativeTime(value: string) {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return 'Bây giờ'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}p`
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}g`
  return new Date(value).toLocaleDateString('vi-VN', { weekday: 'short' })
}

function toChat(room: ApiRoomSummary): Chat {
  const latest = room.messages[0]
  return {
    id: room.id,
    name: room.name,
    preview: latest?.content ?? 'Nhóm chat vừa được tạo',
    time: relativeTime(room.updatedAt),
    activeAgents: room.characters.length,
  }
}

function toMessage(message: ApiMessage): Message {
  const isMe = Boolean(message.authorUserId)
  const reactions = Object.entries(message.reactions.reduce<Record<string, number>>((result, reaction) => {
    result[reaction.emoji] = (result[reaction.emoji] ?? 0) + 1
    return result
  }, {})).map(([emoji, count]) => ({ emoji, count }))
  return {
    id: message.id,
    author: isMe ? 'me' : message.authorCharacterId ?? 'ai',
    name: isMe ? message.authorUser?.displayName ?? 'Bạn' : message.authorCharacter?.name ?? 'AI',
    time: new Date(message.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    text: message.content,
    accent: isMe ? 'violet' : toAccent(message.authorCharacter?.avatarColor),
    initials: isMe ? initialsOf(message.authorUser?.displayName) : message.authorCharacter?.initials,
    replyTo: message.parent?.authorCharacter?.name ?? message.parent?.authorUser?.displayName ?? undefined,
    reactions: reactions.length ? reactions : undefined,
    continuation: !isMe && Boolean(message.metadata?.bubbleGroupId) && typeof message.metadata?.partIndex === 'number' && message.metadata.partIndex > 0,
  }
}

function initialsOf(name?: string) {
  return (name ?? 'Bạn').split(/\s+/).slice(-2).map((part) => part[0]?.toUpperCase()).join('')
}

function App() {
  const [user, setUser] = useState<ApiUser | null>(null)
  const [view, setView] = useState<ViewMode>('chat')
  const [chats, setChats] = useState<Chat[]>([])
  const [activeChat, setActiveChat] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [allAgents, setAllAgents] = useState<Agent[]>([])
  const [characters, setCharacters] = useState<ApiCharacter[]>([])
  const [modelCatalog, setModelCatalog] = useState<ApiModelCatalog | null>(null)
  const [activeRoom, setActiveRoom] = useState<ApiRoom | null>(null)
  const [roomAgents, setRoomAgents] = useState<Agent[]>([])
  const [activeRuns, setActiveRuns] = useState<ApiRun[]>([])
  const [draft, setDraft] = useState('')
  const [modal, setModal] = useState<ModalKind>(null)
  const [modalBusy, setModalBusy] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [editingCharacter, setEditingCharacter] = useState<ApiCharacter | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ApiCharacter | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleteRoomTarget, setDeleteRoomTarget] = useState<Chat | null>(null)
  const [deleteRoomBusy, setDeleteRoomBusy] = useState(false)
  const [deleteRoomError, setDeleteRoomError] = useState<string | null>(null)
  const [characterSearch, setCharacterSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [showMembers, setShowMembers] = useState(() => window.innerWidth > 1120)
  const [toast, setToast] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const endRef = useRef<HTMLDivElement>(null)
  const activeChatRef = useRef('')
  const guideTourRef = useRef<ReturnType<typeof createOnboardingTour> | null>(null)
  const guideTimerRef = useRef<number | null>(null)
  const currentChat = chats.find((chat) => chat.id === activeChat) ?? chats[0] ?? { id: '', name: 'Chưa có nhóm chat', preview: '', time: '', activeAgents: 0 }
  const typing = activeRuns.length > 0
  const visibleTypingRun = activeRuns.find((run) => run.status === 'RUNNING') ?? activeRuns.find((run) => run.status === 'QUEUED')

  const startGuideTour = useCallback(() => {
    if (guideTimerRef.current !== null) window.clearTimeout(guideTimerRef.current)
    guideTourRef.current?.destroy()

    const compact = window.innerWidth <= 860
    setModal(null)
    setEditingCharacter(null)
    setDeleteTarget(null)
    setDeleteRoomTarget(null)
    setView('chat')
    setSearchOpen(false)
    setSidebarOpen(compact)

    guideTimerRef.current = window.setTimeout(() => {
      const tour = createOnboardingTour({
        compact,
        onSidebarOpenChange: setSidebarOpen,
        onDestroyed: () => {
          guideTourRef.current = null
          if (compact) setSidebarOpen(false)
        },
      })
      guideTourRef.current = tour
      tour.drive()
    }, compact ? 320 : 90)
  }, [])

  const hydrateRoom = async (roomId: string) => {
    const room = await api.getRoom(roomId)
    if (activeChatRef.current !== roomId) return room
    setActiveRoom(room)
    setRoomAgents(room.characters.map((item) => toAgent(item.character)))
    setMessages(room.messages.map(toMessage))
    setActiveRuns(room.runs)
    setChats((items) => items.map((item) => item.id === roomId ? {
      ...item,
      name: room.name,
      activeAgents: room.characters.length,
      preview: room.messages.at(-1)?.content ?? item.preview,
      time: relativeTime(room.updatedAt),
    } : item))
    return room
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const bootstrap = await api.bootstrap()
        if (!bootstrap.user) throw new Error('Database chưa có người dùng. Hãy chạy seed trước.')
        const [profile, characters, rooms, models] = await Promise.all([
          api.getUser(bootstrap.user.id),
          api.getCharacters(bootstrap.user.id),
          api.getRooms(bootstrap.user.id),
          api.getModels().catch(() => null),
        ])
        if (cancelled) return
        setUser(profile)
        setCharacters(characters)
        setAllAgents(characters.map(toAgent))
        setModelCatalog(models)
        setChats(rooms.map(toChat))
        const firstRoomId = rooms[0]?.id ?? ''
        setActiveChat(firstRoomId)
        activeChatRef.current = firstRoomId
        if (firstRoomId) await hydrateRoom(firstRoomId)
      } catch (error) {
        if (!cancelled) setToast(error instanceof Error ? error.message : 'Không thể kết nối backend.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  useEffect(() => {
    if (loading || !user || hasCompletedOnboardingTour()) return
    guideTimerRef.current = window.setTimeout(startGuideTour, 850)
    return () => {
      if (guideTimerRef.current !== null) window.clearTimeout(guideTimerRef.current)
    }
  }, [loading, user, startGuideTour])

  useEffect(() => () => {
    if (guideTimerRef.current !== null) window.clearTimeout(guideTimerRef.current)
    guideTourRef.current?.destroy()
  }, [])

  useEffect(() => {
    if (!toast) return
    const timeout = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timeout)
  }, [toast])

  const visibleMessages = useMemo(() => {
    if (!search.trim()) return messages
    return messages.filter((message) => message.text.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')))
  }, [messages, search])

  const pollUntilSettled = async (roomId: string) => {
    for (let attempt = 0; attempt < 170; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 700))
      if (activeChatRef.current !== roomId) return
      try {
        const room = await hydrateRoom(roomId)
        if (!room.runs.length) {
          if (user) {
            const notifications = await api.getNotifications(user.id)
            const latest = notifications[0]
            if (latest) setToast(`${latest.title}${latest.body ? ` — ${latest.body}` : ''}`)
          }
          return
        }
      } catch {
        setToast('Mất kết nối khi chờ AI. Tin nhắn vẫn được lưu trong database.')
        return
      }
    }
    setToast('AI đang mất nhiều thời gian hơn dự kiến. Bạn có thể quay lại nhóm sau.')
  }

  const sendMessage = async () => {
    const value = draft.trim()
    if (!value || typing || !user || !activeChat) return
    setDraft('')
    try {
      const result = await api.sendMessage(activeChat, { authorUserId: user.id, content: value })
      setActiveRuns(result.orchestration.runs)
      await hydrateRoom(activeChat)
      if (!result.orchestration.runs.length) {
        const providers = result.orchestration.missingProviders.map((item) => item === 'GROQ' ? 'Groq' : 'Google AI').join(' và ')
        setToast(providers ? `Hãy thêm khóa ${providers} để các nhân vật trả lời.` : 'Chưa có nhân vật phù hợp để trả lời.')
        setModalError(null)
        setModal('settings')
        return
      }
      void pollUntilSettled(activeChat)
    } catch (error) {
      setDraft(value)
      setToast(error instanceof Error ? error.message : 'Không thể gửi tin nhắn.')
    }
  }

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const selectChat = async (roomId: string) => {
    setView('chat')
    setActiveChat(roomId)
    activeChatRef.current = roomId
    setMessages([])
    setActiveRuns([])
    setActiveRoom(null)
    try {
      const room = await hydrateRoom(roomId)
      if (room.runs.length) void pollUntilSettled(roomId)
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Không thể mở nhóm chat.')
    }
  }

  const submitModal = async (payload: ModalPayload) => {
    if (!user) return
    setModalBusy(true)
    setModalError(null)
    try {
      if (payload.kind === 'group') {
        const room = await api.createRoom({ ownerId: user.id, name: payload.name, sharedContext: payload.context || undefined, characterIds: payload.characterIds })
        const rooms = await api.getRooms(user.id)
        setChats(rooms.map(toChat))
        setModal(null)
        await selectChat(room.id)
        setToast(`Đã tạo nhóm “${payload.name}”`)
      } else if (payload.kind === 'character') {
        const input = {
          name: payload.name,
          role: payload.role,
          description: payload.description || undefined,
          systemPrompt: payload.systemPrompt,
          greeting: payload.greeting || undefined,
          avatarColor: payload.avatarColor,
          provider: payload.provider,
          model: payload.model,
          temperature: payload.temperature,
          topP: payload.topP,
          maxOutputTokens: payload.maxOutputTokens,
        }
        if (payload.characterId) await api.updateCharacter(payload.characterId, user.id, input)
        else await api.createCharacter({ ownerId: user.id, ...input })
        const refreshedCharacters = await api.getCharacters(user.id)
        setCharacters(refreshedCharacters)
        setAllAgents(refreshedCharacters.map(toAgent))
        if (activeChat) await hydrateRoom(activeChat)
        setModal(null)
        setEditingCharacter(null)
        setToast(payload.characterId ? `Đã cập nhật “${payload.name}”` : `Đã tạo nhân vật “${payload.name}”`)
      } else {
        await api.updateUser(user.id, { displayName: payload.displayName, bio: payload.bio })
        if (payload.groqKey) await api.saveCredential(user.id, 'GROQ', payload.groqKey)
        if (payload.googleKey) await api.saveCredential(user.id, 'GOOGLE', payload.googleKey)
        const profile = await api.getUser(user.id)
        setUser(profile)
        setModal(null)
        setToast('Đã lưu hồ sơ và khóa API an toàn.')
      }
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Không thể lưu thay đổi.')
    } finally {
      setModalBusy(false)
    }
  }

  const checkCredential = async (provider: ApiProvider, pendingApiKey: string) => {
    if (!user) throw new Error('Chưa tải được thông tin người dùng.')
    if (pendingApiKey.trim()) await api.saveCredential(user.id, provider, pendingApiKey.trim())
    const health = await api.checkCredential(user.id, provider, true)
    const profile = await api.getUser(user.id)
    setUser(profile)
    return health
  }

  const addReaction = (id: string, emoji: string) => {
    setMessages((items) => items.map((message) => {
      if (message.id !== id) return message
      const reactions = [...(message.reactions ?? [])]
      const existing = reactions.find((reaction) => reaction.emoji === emoji)
      if (existing) existing.count += 1
      else reactions.push({ emoji, count: 1 })
      return { ...message, reactions }
    }))
  }

  const showNotifications = async () => {
    if (!user) return
    try {
      const notifications = await api.getNotifications(user.id)
      const latest = notifications[0]
      setToast(latest ? `${latest.title}${latest.body ? ` — ${latest.body}` : ''}` : 'Bạn không có thông báo mới')
    } catch {
      setToast('Chưa thể tải thông báo.')
    }
  }

  const updateRoomMember = async (characterId: string, replyWeight: number, followUpChance: number, replyStyle: ChatReplyStyle) => {
    if (!user || !activeRoom) throw new Error('Chưa tải được thông tin nhóm chat.')
    await api.updateRoomCharacter(activeRoom.id, characterId, { ownerId: user.id, replyWeight, followUpChance, replyStyle })
    await hydrateRoom(activeRoom.id)
    setToast(replyWeight === 0 ? 'Đã cấm AI này tự tham gia chat.' : `Đã lưu nhịp nhắn “${replyStyleLabel(replyStyle)}”.`)
  }

  const removeRoomMember = async (characterId: string) => {
    if (!user || !activeRoom) throw new Error('Chưa tải được thông tin nhóm chat.')
    await api.removeRoomCharacter(activeRoom.id, characterId, user.id)
    const rooms = await api.getRooms(user.id)
    setChats(rooms.map(toChat))
    await hydrateRoom(activeRoom.id)
    setToast('Đã gỡ nhân vật khỏi cuộc hội thoại. Tin nhắn cũ vẫn được giữ lại.')
  }

  const updateActiveRoom = async (input: { orchestrationMode?: OrchestrationMode; allowAgentToAgent?: boolean; maxAgentTurns?: number; sharedContext?: string | null; sharedRules?: string | null; sharedKnowledge?: string | null }) => {
    if (!user || !activeRoom) throw new Error('Chưa tải được thông tin nhóm chat.')
    await api.updateRoomSettings(activeRoom.id, { ownerId: user.id, ...input })
    await hydrateRoom(activeRoom.id)
    setToast(input.orchestrationMode ? 'Đã cập nhật cách điều phối cuộc trò chuyện.' : 'Đã lưu luật lệ và kiến thức chung.')
  }

  const editCharacter = (character: ApiCharacter) => {
    setEditingCharacter(character)
    setModalError(null)
    setModal('character')
  }

  const confirmDeleteCharacter = async () => {
    if (!user || !deleteTarget) return
    setDeleteBusy(true)
    setDeleteError(null)
    try {
      const deletedName = deleteTarget.name
      await api.deleteCharacter(deleteTarget.id, user.id)
      const [refreshedCharacters, refreshedRooms] = await Promise.all([
        api.getCharacters(user.id),
        api.getRooms(user.id),
      ])
      setCharacters(refreshedCharacters)
      setAllAgents(refreshedCharacters.map(toAgent))
      setChats(refreshedRooms.map(toChat))
      if (activeChat) await hydrateRoom(activeChat)
      setDeleteTarget(null)
      setToast(`Đã xóa “${deletedName}” khỏi các cuộc trò chuyện mới.`)
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Không thể xóa nhân vật.')
    } finally {
      setDeleteBusy(false)
    }
  }

  const confirmDeleteRoom = async () => {
    if (!user || !deleteRoomTarget) return
    setDeleteRoomBusy(true)
    setDeleteRoomError(null)
    try {
      const deletedRoom = deleteRoomTarget
      await api.deleteRoom(deletedRoom.id, user.id)
      const refreshedRooms = await api.getRooms(user.id)
      setChats(refreshedRooms.map(toChat))
      setDeleteRoomTarget(null)

      if (activeChat === deletedRoom.id) {
        const nextRoomId = refreshedRooms[0]?.id ?? ''
        setActiveChat(nextRoomId)
        activeChatRef.current = nextRoomId
        setMessages([])
        setActiveRuns([])
        setActiveRoom(null)
        setRoomAgents([])
        setShowMembers(false)
        if (nextRoomId) await hydrateRoom(nextRoomId)
      }
      setToast(`Đã xóa cuộc hội thoại “${deletedRoom.name}”.`)
    } catch (error) {
      setDeleteRoomError(error instanceof Error ? error.message : 'Không thể xóa cuộc hội thoại.')
    } finally {
      setDeleteRoomBusy(false)
    }
  }

  const openModal = (kind: ModalKind) => {
    if (kind === 'character') setEditingCharacter(null)
    setModalError(null)
    setModal(kind)
  }

  const closeModal = () => {
    setModal(null)
    setEditingCharacter(null)
    setModalError(null)
  }

  return (
    <div className="app-shell">
      <Sidebar chats={chats} activeChat={activeChat} view={view} onSelect={(id) => void selectChat(id)} onDelete={(chat) => { setDeleteRoomError(null); setDeleteRoomTarget(chat) }} onManageCharacters={() => setView('characters')} onModal={openModal} onHelp={startGuideTour} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Mở menu"><Menu size={20} /></button>
          <div className="room-identity">
            <div className="room-icon">{view === 'characters' ? <Bot size={20} /> : <UsersRound size={20} />}</div>
            {view === 'characters'
              ? <div><div className="room-title-row"><h1>Quản lý nhân vật</h1></div><span><i /> {characters.length} AI đang hoạt động</span></div>
              : <div><div className="room-title-row"><h1>{currentChat.name}</h1><ChevronDown size={15} /></div><span><i /> {currentChat.activeAgents} AI đang hoạt động</span></div>}
          </div>

          <div className="topbar-actions">
            {view === 'chat' && <div className={`search-wrap ${searchOpen ? 'expanded' : ''}`} data-tour="search">
              <Search size={18} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} onFocus={() => setSearchOpen(true)} placeholder="Tìm trong trò chuyện..." aria-label="Tìm tin nhắn" />
              {searchOpen && <button onClick={() => { setSearch(''); setSearchOpen(false) }} aria-label="Đóng tìm kiếm"><X size={14} /></button>}
              <kbd>⌘ F</kbd>
            </div>}
            <button className="icon-button notification-button" onClick={() => void showNotifications()} aria-label="Thông báo"><Bell size={19} /><i /></button>
            <div className="profile-mini" onClick={() => openModal('settings')}><Avatar accent="violet" initials={initialsOf(user?.displayName)} size="sm" online /><span>{user?.displayName ?? 'Đang tải...'}</span><ChevronDown size={14} /></div>
          </div>
        </header>

        {view === 'characters' ? <CharacterManager characters={characters} search={characterSearch} onSearch={setCharacterSearch} onCreate={() => openModal('character')} onEdit={editCharacter} onDelete={(character) => { setDeleteError(null); setDeleteTarget(character) }} /> : <div className="conversation-layout">
          <section className="conversation" data-tour="conversation">
            <div className="conversation-inner">
              <div className="day-divider"><span>HÔM NAY</span></div>
              <div className="context-card">
                <div><Sparkles size={17} /></div>
                <p><strong>Một nơi để bạn có thể cãi nhau (hoặc xem cãi nhau) với AI.</strong><br />Đừng tạo nhân vật đối nghịch quá không đấm nhau đấy</p>
                <button data-tour="members" onClick={() => setShowMembers(true)}>Xem thành viên</button>
              </div>

              {loading ? <div className="empty-search"><Sparkles size={24} /><strong>Đang kết nối PostgreSQL...</strong><span>Tải nhóm chat và các nhân vật của bạn.</span></div> : visibleMessages.length ? visibleMessages.map((message) => <MessageItem message={message} agents={roomAgents} key={message.id} onReact={addReaction} />) : <div className="empty-search"><Search size={24} /><strong>{search ? 'Không tìm thấy tin nhắn' : 'Nhóm chat chưa có tin nhắn'}</strong><span>{search ? 'Thử một từ khóa khác nhé.' : 'Hãy bắt đầu cuộc trò chuyện.'}</span></div>}

              {visibleTypingRun && <div className="typing-row" key={visibleTypingRun.id}>
                <Avatar accent={toAccent(visibleTypingRun.character.avatarColor)} initials={visibleTypingRun.character.initials} size="md" online />
                <div><strong>{visibleTypingRun.character.name}</strong><span className="typing-bubble"><i /><i /><i /></span><small>{visibleTypingRun.status === 'QUEUED' ? 'đang đọc cuộc trò chuyện...' : 'đang soạn tin...'}</small></div>
              </div>}
              <div ref={endRef} />
            </div>

            <div className="composer-area" data-tour="composer">
              <div className="composer">
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onComposerKeyDown} placeholder="Nhắn điều gì đó cho cả nhóm..." rows={1} />
                <div className="composer-tools">
                  <div>
                    <button title="Đính kèm tệp"><Paperclip size={18} /></button>
                    <button title="Thêm hình ảnh"><Image size={18} /></button>
                    <button title="Chọn nhân vật trả lời"><Bot size={18} /></button>
                  </div>
                  <div>
                    <button title="Nhập bằng giọng nói"><Mic size={18} /></button>
                    <button className="send-button" onClick={() => void sendMessage()} disabled={!draft.trim() || typing || !activeChat} aria-label="Gửi tin nhắn"><Send size={17} fill="currentColor" /></button>
                  </div>
                </div>
              </div>
              <div className="composer-note"><span>Enter để gửi · Shift + Enter để xuống dòng</span><span><Sparkles size={12} /> Ây bro, đừng tin AI quá đấy, app giờ chưa có tính năng tra web đâu</span></div>
            </div>
          </section>

          <RoomControlPanel key={activeRoom?.id ?? activeChat} room={activeRoom} open={showMembers} onClose={() => setShowMembers(false)} onCreateCharacter={() => openModal('character')} onUpdateMember={updateRoomMember} onRemoveMember={removeRoomMember} onUpdateRoom={updateActiveRoom} />
        </div>}
      </main>

      {view === 'chat' && <button className={`panel-tab ${showMembers ? 'hidden' : ''}`} onClick={() => setShowMembers(true)} aria-label="Mở danh sách thành viên"><ChevronLeft size={16} /></button>}
      {toast && <div className="toast"><div><Bell size={16} /></div><span>{toast}</span><button onClick={() => setToast(null)}><X size={14} /></button></div>}
      <Modal key={`${modal ?? 'closed'}-${editingCharacter?.id ?? 'new'}`} kind={modal} agents={allAgents} user={user} editingCharacter={editingCharacter} modelCatalog={modelCatalog} busy={modalBusy} error={modalError} onClose={closeModal} onSubmit={submitModal} onCheckCredential={checkCredential} />
      <DeleteCharacterDialog character={deleteTarget} busy={deleteBusy} error={deleteError} onCancel={() => { if (!deleteBusy) { setDeleteTarget(null); setDeleteError(null) } }} onConfirm={() => void confirmDeleteCharacter()} />
      <DeleteRoomDialog chat={deleteRoomTarget} busy={deleteRoomBusy} error={deleteRoomError} onCancel={() => { if (!deleteRoomBusy) { setDeleteRoomTarget(null); setDeleteRoomError(null) } }} onConfirm={() => void confirmDeleteRoom()} />
    </div>
  )
}

export default App
