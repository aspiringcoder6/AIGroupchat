import { driver, type DriveStep, type Driver } from 'driver.js'

const TOUR_STORAGE_KEYS = {
  onboarding: 'hoi-ai:onboarding-tour:v1',
  character: 'hoi-ai:character-tour:v1',
} as const

function persistTourCompletion(storageKey: string) {
  try {
    window.localStorage.setItem(storageKey, 'completed')
  } catch {
    // Tour vẫn hoạt động nếu trình duyệt chặn localStorage.
  }
}

export function hasCompletedOnboardingTour() {
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEYS.onboarding) === 'completed'
  } catch {
    return false
  }
}

export function hasCompletedCharacterTour() {
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEYS.character) === 'completed'
  } catch {
    return false
  }
}

function createGuide(steps: DriveStep[], onDestroyed: () => void, storageKey?: string) {
  return driver({
    animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    overlayColor: '#020805',
    overlayOpacity: 0.78,
    stagePadding: 8,
    stageRadius: 12,
    popoverClass: 'hoi-ai-tour',
    popoverOffset: 12,
    allowKeyboardControl: true,
    disableActiveInteraction: true,
    skipMissingElement: true,
    showProgress: true,
    progressText: '{{current}} / {{total}}',
    nextBtnText: 'Tiếp theo',
    prevBtnText: 'Quay lại',
    doneBtnText: 'Hoàn tất',
    steps,
    onDestroyed: () => {
      if (storageKey) persistTourCompletion(storageKey)
      onDestroyed()
    },
  })
}

export function createOnboardingTour({
  compact,
  onSidebarOpenChange,
  onDestroyed,
}: {
  compact: boolean
  onSidebarOpenChange: (open: boolean) => void
  onDestroyed: () => void
}): Driver {
  let guide: Driver

  const leaveSidebar = () => {
    if (!compact) {
      guide.moveNext()
      return
    }
    onSidebarOpenChange(false)
    window.setTimeout(() => guide.moveNext(), 280)
  }

  const returnToSidebar = () => {
    if (!compact) {
      guide.movePrevious()
      return
    }
    onSidebarOpenChange(true)
    window.setTimeout(() => guide.movePrevious(), 280)
  }

  const steps: DriveStep[] = [
    {
      popover: {
        title: 'Chào mừng em đến với AI lọ mọ 👋',
        description: 'Trong khoảng một phút, anh Hiếu sẽ chỉ cho em cách tạo nhân vật, lập nhóm và bắt đầu một cuộc trò chuyện nhiều AI.',
      },
    },
    {
      element: '[data-tour="settings"]',
      popover: {
        title: '1. Kết nối nhà cung cấp AI',
        description: 'Mở Cài đặt cá nhân để lưu và kiểm tra khóa Groq hoặc Google AI Studio. Khóa được mã hóa trước khi lưu.',
        side: 'right',
        align: 'end',
      },
    },
    {
      element: '[data-tour="create-character"]',
      popover: {
        title: '2. Tạo một nhân vật AI',
        description: 'Đặt tên, tính cách, cách nói chuyện và chọn model. Mỗi nhân vật có thể dùng provider và model khác nhau.',
        side: 'right',
        align: 'start',
      },
    },
    {
      element: '[data-tour="create-chat"]',
      popover: {
        title: '3. Lập nhóm trò chuyện',
        description: 'Chọn các nhân vật sẽ tham gia và thêm bối cảnh ban đầu. Em có thể điều chỉnh từng AI sau khi tạo nhóm.',
        side: 'right',
        align: 'start',
      },
    },
    {
      element: '[data-tour="recent-chats"]',
      popover: {
        title: 'Các nhóm gần đây',
        description: 'Chuyển nhanh giữa các cuộc hội thoại tại đây. Nút ba chấm của mỗi nhóm cho phép xóa cuộc hội thoại.',
        side: 'right',
        align: 'center',
      },
    },
    {
      element: '[data-tour="help"]',
      popover: {
        title: 'Mở lại hướng dẫn bất cứ lúc nào',
        description: 'Nếu quên một chức năng, hãy bấm lại nút này để chạy tour từ đầu.',
        side: 'right',
        align: 'end',
        onNextClick: leaveSidebar,
      },
    },
    {
      element: '[data-tour="conversation"]',
      popover: {
        title: 'Không gian trò chuyện chung',
        description: 'Ở đây sẽ là chỗ AI trả lời và trò chuyện với nhau',
        side: 'top',
        align: 'center',
        onPrevClick: returnToSidebar,
      },
    },
    {
      element: '[data-tour="composer"]',
      popover: {
        title: 'Nhắn cho cả nhóm',
        description: 'Nhập nội dung rồi nhấn Enter để gửi. Shift + Enter dùng để xuống dòng; hệ thống sẽ lần lượt gọi các AI phù hợp.',
        side: 'top',
        align: 'center',
      },
    },
    ...(compact ? [{
      popover: {
        title: 'Điều phối từng AI',
        description: 'Trên điện thoại, bấm tab mũi tên ở cạnh phải để mở bảng thành viên. Tại đó em có thể chỉnh tần suất trả lời, follow-up, nhịp nhắn và luật chung.',
      },
    }] : [{
      element: '[data-tour="members"]',
      popover: {
        title: 'Điều phối từng AI',
        description: 'Mở bảng thành viên để chỉnh tần suất trả lời, follow-up, nhịp nhắn, luật chung hoặc gỡ AI khỏi nhóm.',
        side: 'bottom' as const,
        align: 'center' as const,
      },
    }]),
    ...(!compact ? [{
      element: '[data-tour="search"]',
      popover: {
        title: 'Tìm lại tin nhắn',
        description: 'Dùng ô tìm kiếm khi cuộc hội thoại đã dài. Chỉ các tin chứa từ khóa sẽ được hiển thị.',
        side: 'bottom' as const,
        align: 'end' as const,
      },
    }] : []),
    {
      popover: {
        title: 'You are ready ✨',
        description: 'Hết rồi đấy, ko thông minh được bằng ChatGPT đâu nma mong là em cũng sẽ có chút niềm vui với cái này, lỗi gì báo lại nhé',
      },
    },
  ]

  guide = createGuide(steps, onDestroyed, TOUR_STORAGE_KEYS.onboarding)

  return guide
}

export function createCharacterFormTour(onDestroyed: () => void) {
  const steps: DriveStep[] = [
    {
      element: '[data-tour="character-guide"]',
      popover: {
        title: 'Thiết kế một nhân vật có cá tính',
        description: 'Tour này giải thích những phần ảnh hưởng trực tiếp đến cách AI nói chuyện và chi phí sử dụng.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="character-name"]',
      popover: {
        title: 'Tên nhân vật',
        description: 'Dùng một cái tên dễ nhận biết trong group chat. Tên không quyết định tính cách; phần lời nhắc phía dưới mới là nơi quan trọng nhất.',
        side: 'right',
        align: 'center',
      },
    },
    {
      element: '[data-tour="character-role"]',
      popover: {
        title: 'Vai trò hiển thị',
        description: 'Viết ngắn gọn như “nhà tư duy phản biện” hoặc “người lắng nghe”. Vai trò giúp bạn phân biệt các AI trong danh sách.',
        side: 'right',
        align: 'center',
      },
    },
    {
      element: '[data-tour="character-persona"]',
      popover: {
        title: 'Tính cách và cách phản hồi',
        description: 'Hãy mô tả niềm tin, giọng điệu, điều nên làm và điều cần tránh. Càng cụ thể, nhân vật càng nhất quán khi tranh luận với AI khác.',
        side: 'right',
        align: 'center',
      },
    },
    {
      element: '[data-tour="character-appearance"]',
      popover: {
        title: 'Màu đại diện',
        description: 'Màu chỉ dùng để nhận biết nhân vật trong tin nhắn và danh sách thành viên, không ảnh hưởng đến câu trả lời.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="character-provider"]',
      popover: {
        title: 'Chọn nhà cung cấp',
        description: 'Groq ưu tiên tốc độ; Google AI có các model Gemini với Free tier. Nhân vật chỉ trả lời khi provider tương ứng đã có API key hợp lệ.',
        side: 'top',
        align: 'center',
      },
    },
    {
      element: '[data-tour="character-model"]',
      popover: {
        title: 'Chọn model phù hợp',
        description: 'Model rẻ và nhanh hợp với AI nói thường xuyên; model mạnh phù hợp cho điều phối, cố vấn hoặc phản biện khó. Phần mô tả bên dưới giúp so sánh.',
        side: 'top',
        align: 'center',
      },
    },
    {
      element: '[data-tour="character-generation"]',
      popover: {
        title: 'Thông số nâng cao',
        description: 'Độ sáng tạo cao tạo câu trả lời đa dạng hơn. Top P nên giữ mặc định nếu chưa quen. Token tối đa giới hạn độ dài mỗi lượt AI.',
        side: 'top',
        align: 'center',
      },
    },
    {
      element: '[data-tour="character-save"]',
      popover: {
        title: 'Lưu nhân vật',
        description: 'Sau khi lưu, hãy thêm nhân vật vào một nhóm. Bạn luôn có thể quay lại tab Quản lý nhân vật để chỉnh sửa hoặc xóa.',
        side: 'top',
        align: 'end',
      },
    },
  ]

  return createGuide(steps, onDestroyed, TOUR_STORAGE_KEYS.character)
}

export function createRoomSettingsTour({
  openFirstMember,
  showMembers,
  showOrchestration,
  showContext,
  onDestroyed,
}: {
  openFirstMember: () => void
  showMembers: () => void
  showOrchestration: () => void
  showContext: () => void
  onDestroyed: () => void
}) {
  let guide: Driver

  const transition = (action: () => void, direction: 'next' | 'previous') => {
    action()
    window.setTimeout(() => direction === 'next' ? guide.moveNext() : guide.movePrevious(), 240)
  }

  const steps: DriveStep[] = [
    {
      element: '[data-tour="room-guide"]',
      popover: {
        title: 'Trung tâm điều phối cuộc trò chuyện',
        description: 'Các thiết lập ở đây chỉ áp dụng cho nhóm hiện tại. Cùng một nhân vật có thể hoạt động khác nhau ở nhóm khác.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="room-members"]',
      popover: {
        title: 'Cấu hình riêng từng AI',
        description: 'Bấm một nhân vật để chỉnh khả năng giành lượt nói, follow-up và cách tách câu trả lời thành bong bóng chat.',
        side: 'left',
        align: 'center',
      },
    },
    {
      element: '[data-tour="room-member"]',
      popover: {
        title: 'Mở chi tiết một AI',
        description: 'Tour sẽ dùng nhân vật đầu tiên để minh họa. Không có thay đổi nào được lưu trong lúc xem hướng dẫn.',
        side: 'left',
        align: 'center',
        onNextClick: () => transition(openFirstMember, 'next'),
      },
    },
    {
      element: '[data-tour="member-reply-frequency"]',
      popover: {
        title: 'Tần suất mở lời',
        description: '0% là cấm chat, mức cao hơn làm AI được chọn thường xuyên hơn. Nếu tất cả bằng 0%, hệ thống vẫn chọn một AI dự phòng.',
        side: 'left',
        align: 'center',
        onPrevClick: () => transition(showMembers, 'previous'),
      },
    },
    {
      element: '[data-tour="member-follow-up"]',
      popover: {
        title: 'Tần suất follow-up',
        description: 'Điều chỉnh xác suất AI phản hồi tiếp sau lượt đầu, giúp các AI đồng tình, phản biện hoặc hỏi nhau tự nhiên hơn.',
        side: 'left',
        align: 'center',
      },
    },
    {
      element: '[data-tour="member-reply-style"]',
      popover: {
        title: 'Nhịp nhắn tin',
        description: 'Gọn cho một bong bóng ngắn; Tự nhiên là mặc định; Chat nhanh tách nhiều tin ngắn; Chi tiết ưu tiên giải thích kỹ.',
        side: 'left',
        align: 'center',
      },
    },
    {
      element: '[data-tour="member-save"]',
      popover: {
        title: 'Lưu cấu hình của AI',
        description: 'Các thanh trượt chỉ có hiệu lực sau khi bấm lưu. Cấu hình này không làm thay đổi tính cách gốc của nhân vật.',
        side: 'left',
        align: 'end',
        onNextClick: () => transition(showMembers, 'next'),
      },
    },
    {
      element: '[data-tour="orchestration-entry"]',
      popover: {
        title: 'Điều phối toàn nhóm',
        description: 'Chọn cách AI giành lượt nói và giới hạn số AI được phép phản hồi sau mỗi tin nhắn của bạn.',
        side: 'left',
        align: 'center',
        onPrevClick: () => transition(openFirstMember, 'previous'),
        onNextClick: () => transition(showOrchestration, 'next'),
      },
    },
    {
      element: '[data-tour="orchestration-modes"]',
      popover: {
        title: 'Bốn chế độ điều phối',
        description: 'Tự nhiên phù hợp đa số trường hợp; Luân phiên chia lượt đều; Chỉ định ưu tiên AI được nhắc tên; Điều phối viên ưu tiên AI có trọng số cao.',
        side: 'left',
        align: 'center',
        onPrevClick: () => transition(showMembers, 'previous'),
      },
    },
    {
      element: '[data-tour="orchestration-followups"]',
      popover: {
        title: 'Cho phép AI nói với nhau',
        description: 'Tắt follow-up nếu bạn chỉ muốn một AI trả lời. Khi bật, các lượt vẫn chạy tuần tự để AI sau đọc được AI trước.',
        side: 'left',
        align: 'center',
      },
    },
    {
      element: '[data-tour="orchestration-turns"]',
      popover: {
        title: 'Giới hạn số lượt',
        description: 'Giới hạn thấp tiết kiệm token và giữ chat gọn. Tăng lên khi bạn muốn nhiều góc nhìn hoặc một cuộc tranh luận dài hơn.',
        side: 'left',
        align: 'center',
      },
    },
    {
      element: '[data-tour="orchestration-save"]',
      popover: {
        title: 'Lưu điều phối',
        description: 'Các lựa chọn áp dụng từ tin nhắn tiếp theo và không thay đổi lịch sử đã có.',
        side: 'left',
        align: 'end',
        onNextClick: () => transition(showMembers, 'next'),
      },
    },
    {
      element: '[data-tour="context-entry"]',
      popover: {
        title: 'Ngữ cảnh chung',
        description: 'Đây là nơi cung cấp mục tiêu, luật và kiến thức mà mọi AI trong nhóm đều phải biết.',
        side: 'left',
        align: 'center',
        onPrevClick: () => transition(showOrchestration, 'previous'),
        onNextClick: () => transition(showContext, 'next'),
      },
    },
    {
      element: '[data-tour="context-memory"]',
      popover: {
        title: 'Bộ nhớ tự động',
        description: 'Khi chat đủ dài, hệ thống nén phần lịch sử cũ thành tóm tắt để giữ ngữ cảnh mà không gửi lại quá nhiều token.',
        side: 'left',
        align: 'center',
        onPrevClick: () => transition(showMembers, 'previous'),
      },
    },
    {
      element: '[data-tour="context-fields"]',
      popover: {
        title: 'Bối cảnh, luật và kiến thức',
        description: 'Bối cảnh mô tả tình huống; luật quy định cách hành xử; kiến thức chứa dữ kiện riêng. Nội dung này được thêm vào lời nhắc của mọi AI.',
        side: 'left',
        align: 'center',
      },
    },
    {
      element: '[data-tour="context-save"]',
      popover: {
        title: 'Hoàn tất tùy chỉnh nhóm',
        description: 'Bấm lưu để áp dụng cho các lượt tiếp theo. Bạn có thể mở lại tour bằng nút dấu hỏi trên đầu bảng điều phối.',
        side: 'left',
        align: 'end',
      },
    },
  ]

  guide = createGuide(steps, onDestroyed)
  return guide
}
