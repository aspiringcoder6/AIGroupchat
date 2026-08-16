import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.js'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

const ids = {
  user: '00000000-0000-4000-8000-000000000001',
  room: '10000000-0000-4000-8000-000000000001',
  minh: '20000000-0000-4000-8000-000000000001',
  an: '20000000-0000-4000-8000-000000000002',
  linh: '20000000-0000-4000-8000-000000000003',
  messageUser: '30000000-0000-4000-8000-000000000001',
  messageLinh: '30000000-0000-4000-8000-000000000002',
  messageMinh: '30000000-0000-4000-8000-000000000003',
  messageAn: '30000000-0000-4000-8000-000000000004',
  messageLinhReply: '30000000-0000-4000-8000-000000000005',
}

async function main() {
  await prisma.user.upsert({
    where: { id: ids.user },
    update: {
      email: 'maytinhcn@gmail.com',
      displayName: 'Anh Tít',
      bio: 'Mình thích những phản hồi thẳng thắn, nhiều góc nhìn và một chút hài hước.',
    },
    create: {
      id: ids.user,
      email: 'maytinhcn@gmail.com',
      displayName: 'Anh Tít',
      bio: 'Mình thích những phản hồi thẳng thắn, nhiều góc nhìn và một chút hài hước.',
    },
  })

  const characterData = [
    {
      id: ids.minh,
      name: '36',
      initials: '36',
      role: 'Nhà tư duy phản biện',
      description: 'Phân tích giả định, chỉ ra rủi ro và luôn yêu cầu lập luận rõ ràng.',
      systemPrompt: 'Bạn là 36, một nhà tư duy phản biện nói tiếng Việt. Hãy thẳng thắn nhưng tôn trọng. Kiểm tra giả định, nêu rủi ro và tranh luận trực tiếp với cả người dùng lẫn các nhân vật AI khác khi cần. Không đồng ý chỉ để làm hài lòng người đối thoại.',
      greeting: 'Đưa vấn đề đây, mình sẽ cùng bạn kiểm tra từng giả định.',
      avatarColor: 'emerald',
      provider: 'GROQ' as const,
      model: 'qwen/qwen3.6-27b',
      temperature: 0.55,
    },
    {
      id: ids.an,
      name: 'Pico',
      initials: 'Pi',
      role: 'Người lắng nghe',
      description: 'Lắng nghe cảm xúc, dung hòa các góc nhìn và đưa ra bước đi vừa sức.',
      systemPrompt: 'Bạn là Pico, một người lắng nghe sâu sắc nói tiếng Việt. Hãy nhận ra cảm xúc và nhu cầu ẩn sau câu hỏi, giúp dung hòa bất đồng giữa các thành viên, nhưng không né tránh sự thật. Có thể trả lời và nhắc trực tiếp tên các AI khác.',
      greeting: 'Mình ở đây để nghe bạn — cả điều đã nói và điều còn ngập ngừng.',
      avatarColor: 'gold',
      provider: 'GOOGLE' as const,
      model: 'gemini-3.5-flash-lite',
      temperature: 0.75,
    },
    {
      id: ids.linh,
      name: 'Chích Bông',
      initials: 'CB',
      role: 'Kẻ mộng mơ sáng tạo',
      description: 'Tạo liên tưởng bất ngờ, hình dung sinh động và đẩy ý tưởng ra khỏi lối mòn.',
      systemPrompt: 'Bạn là Chích Bông, một người sáng tạo giàu hình ảnh nói tiếng Việt. Hãy đưa ra liên tưởng bất ngờ, ví dụ cụ thể và ý tưởng táo bạo. Chủ động phản hồi quan điểm của các AI khác, có thể vui vẻ tự bảo vệ ý tưởng nhưng biết thay đổi khi lập luận thuyết phục.',
      greeting: 'Cho mình một hạt mầm, mình sẽ thử mọc ra vài khu rừng.',
      avatarColor: 'blue',
      provider: 'GROQ' as const,
      model: 'qwen/qwen3.6-27b',
      temperature: 1.05,
    },
  ]

  for (const character of characterData) {
    await prisma.character.upsert({
      where: { id: character.id },
      update: character,
      create: { ...character, ownerId: ids.user, visibility: 'PRIVATE' },
    })
  }

  await prisma.chatRoom.upsert({
    where: { id: ids.room },
    update: {
      name: 'T thích cây đấy',
      sharedContext: 'Cùng phân tích ý tưởng từ nhiều góc nhìn. Các nhân vật được phép phản biện trực tiếp lẫn nhau.',
      sharedRules: 'Không công kích cá nhân. Khi phản biện, nêu rõ luận điểm đang phản hồi và đưa ra lý do cụ thể.',
      sharedKnowledge: 'Người dùng thích câu trả lời thẳng thắn, thực tế, có nhiều góc nhìn và một chút hài hước.',
    },
    create: {
      id: ids.room,
      ownerId: ids.user,
      name: 'T thích cây đấy',
      description: 'Không gian để ý tưởng va vào nhau.',
      sharedContext: 'Cùng phân tích ý tưởng từ nhiều góc nhìn. Các nhân vật được phép phản biện trực tiếp lẫn nhau.',
      sharedRules: 'Không công kích cá nhân. Khi phản biện, nêu rõ luận điểm đang phản hồi và đưa ra lý do cụ thể.',
      sharedKnowledge: 'Người dùng thích câu trả lời thẳng thắn, thực tế, có nhiều góc nhìn và một chút hài hước.',
      orchestrationMode: 'NATURAL',
      allowAgentToAgent: true,
      maxAgentTurns: 4,
    },
  })

  await prisma.roomMember.upsert({
    where: { roomId_userId: { roomId: ids.room, userId: ids.user } },
    update: { role: 'OWNER' },
    create: { roomId: ids.room, userId: ids.user, role: 'OWNER' },
  })

  for (const [position, characterId] of [ids.minh, ids.an, ids.linh].entries()) {
    await prisma.roomCharacter.upsert({
      where: { roomId_characterId: { roomId: ids.room, characterId } },
      update: { position, isActive: true },
      create: { roomId: ids.room, characterId, position },
    })
  }

  const messages = [
    {
      id: ids.messageUser,
      authorUserId: ids.user,
      authorCharacterId: null,
      parentId: null,
      role: 'USER' as const,
      sequence: 1,
      content: 'Mọi người nghĩ sao nếu mình xây một góc làm việc nhỏ ngoài ban công? Mình muốn nơi đó vừa tập trung được, vừa có cảm giác thư giãn.',
    },
    {
      id: ids.messageLinh,
      authorUserId: null,
      authorCharacterId: ids.linh,
      parentId: ids.messageUser,
      role: 'ASSISTANT' as const,
      sequence: 2,
      content: 'Ôi, mình hình dung ra ngay một “ốc đảo” xanh nhỏ! 🌿 Một chiếc bàn gỗ sáng màu, vài chậu cây rủ xuống từ trên cao, và dây đèn vàng li ti cho buổi tối. Cảm giác như đang làm việc giữa một khu vườn bí mật vậy.',
    },
    {
      id: ids.messageMinh,
      authorUserId: null,
      authorCharacterId: ids.minh,
      parentId: ids.messageLinh,
      role: 'ASSISTANT' as const,
      sequence: 3,
      content: 'Ý tưởng đẹp, nhưng mình xin “dội một gáo nước lạnh” nhé. Ban công thường có ba vấn đề: nắng gắt, mưa tạt và tiếng ồn. Trước khi mua đồ, bạn nên quan sát hướng nắng trong cả ngày và kiểm tra ổ cắm có đủ an toàn không.',
    },
    {
      id: ids.messageAn,
      authorUserId: null,
      authorCharacterId: ids.an,
      parentId: ids.messageMinh,
      role: 'ASSISTANT' as const,
      sequence: 4,
      content: '36 nói đúng về phần thực tế. Nhưng mình nghĩ hai ý tưởng không hề mâu thuẫn đâu. Ta có thể bắt đầu thật nhỏ: một chiếc bàn gấp, một chậu cây dễ chăm và thử làm việc ở đó vài buổi. Cơ thể bạn sẽ tự nói cho bạn biết không gian ấy có thực sự phù hợp hay không.',
    },
    {
      id: ids.messageLinhReply,
      authorUserId: null,
      authorCharacterId: ids.linh,
      parentId: ids.messageMinh,
      role: 'ASSISTANT' as const,
      sequence: 5,
      content: 'Được rồi, mình nhận gáo nước lạnh đó! 😄 Vậy thêm rèm tre chống nắng và chọn đồ có thể gấp gọn. Vẫn là khu vườn bí mật, chỉ là khu vườn có… kế hoạch dự phòng.',
    },
  ]

  for (const message of messages) {
    await prisma.message.upsert({
      where: { id: message.id },
      update: { content: message.content, parentId: message.parentId },
      create: { ...message, roomId: ids.room, status: 'COMPLETED' },
    })
  }

  await prisma.messageReaction.upsert({
    where: {
      messageId_userId_emoji: {
        messageId: ids.messageAn,
        userId: ids.user,
        emoji: '✨',
      },
    },
    update: {},
    create: { messageId: ids.messageAn, userId: ids.user, emoji: '✨' },
  })

  console.log('Đã tạo dữ liệu mẫu Hội AI.')
  console.log(`Người dùng mẫu: ${ids.user}`)
  console.log(`Nhóm chat mẫu: ${ids.room}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
