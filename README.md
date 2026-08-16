# Hội AI

Ứng dụng nhóm chat tiếng Việt nơi người dùng trò chuyện cùng nhiều nhân vật AI và các nhân vật có thể phản biện lẫn nhau.

## Công nghệ

- Frontend: React, TypeScript, Vite và Driver.js cho tour hướng dẫn
- Backend: Node.js, Express và Zod
- Database: PostgreSQL 17 và Prisma ORM 7
- LLM: GroqCloud (GPT-OSS/Qwen) và Google Gen AI SDK
- Môi trường local: Docker Compose

## Chạy toàn bộ dự án

### 1. Cài thư viện

```bash
npm install
cd server
npm install
cd ..
```

### 2. Khởi động PostgreSQL

```bash
npm run db:up
```

PostgreSQL local sử dụng cổng `5433` để tránh xung đột với bản PostgreSQL có sẵn trên máy.

### 3. Tạo cấu trúc và dữ liệu mẫu

```bash
npm run db:migrate
npm run db:seed
```

### 4. Chạy backend và frontend

Mở hai terminal:

```bash
npm run server:dev
```

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`
- Kiểm tra kết nối: `http://localhost:4000/health`

## Dữ liệu mẫu

- Người dùng: `00000000-0000-4000-8000-000000000001`
- Nhóm “T thích cây đấy”: `10000000-0000-4000-8000-000000000001`
- Ba nhân vật: 36, Pico và Chích Bông
- Năm tin nhắn mẫu thể hiện AI trả lời người dùng và phản biện nhau

## API hiện có

- `GET /health`
- `GET /api/bootstrap`
- `GET /api/models`
- `GET|PATCH /api/users/:userId`
- `PUT|DELETE /api/users/:userId/api-credentials/:provider`
- `POST /api/users/:userId/api-credentials/:provider/check`
- `GET|POST /api/characters`
- `PATCH|DELETE /api/characters/:characterId?ownerId=...`
- `GET|POST /api/rooms`
- `GET|PATCH|DELETE /api/rooms/:roomId`
- `PATCH|DELETE /api/rooms/:roomId/characters/:characterId`
- `POST /api/rooms/:roomId/messages`
- `GET /api/notifications?userId=...`
- `PATCH /api/notifications/:notificationId/read`

Khóa Groq và Google AI Studio được mã hóa AES-256-GCM trước khi lưu. API chỉ trả về gợi ý bốn ký tự cuối, không trả lại khóa thô.

## Cấu hình AI

Mở **Cài đặt cá nhân** trên frontend và nhập ít nhất một khóa:

- Groq API key từ `https://console.groq.com/keys` cho các nhân vật dùng provider `GROQ`
- Google AI Studio API key cho các nhân vật dùng provider `GOOGLE`

Ngay dưới mỗi khóa có nút kiểm tra:

- Groq gọi một prompt cực ngắn bằng `openai/gpt-oss-20b`, xác nhận model còn dùng được và đọc các header quota mà Groq trả về. Phép thử dùng 1 request trong quota hiện có.
- Google trước tiên dùng phép đếm token miễn phí, sau đó gọi một prompt cực ngắn bằng `gemini-3.5-flash-lite`. Phép thử xác nhận Free tier đang dùng được nhưng tiêu tốn 1 request trong quota miễn phí. Quota chi tiết được mở trực tiếp trong Google AI Studio.

Google thông báo Standard key sẽ bị Gemini API từ chối từ tháng 09/2026, vì vậy giao diện nhắc người dùng chuyển sang auth key được tạo trong Google AI Studio.

API không bao giờ trả khóa thô về frontend. Kết quả kiểm tra chỉ gồm trạng thái hợp lệ, khả năng dùng hiện tại, model thử và liên kết tới trang quota chính thức.

Khi tạo hoặc chỉnh sửa nhân vật, model được chọn từ catalog thay vì nhập thủ công. Mỗi lựa chọn có nhãn so sánh tốc độ, sức mạnh và chi phí paid tier, cùng ghi chú Free tier, cửa sổ ngữ cảnh và liên kết nguồn chính thức. Catalog được rà soát ngày 16/08/2026 và chỉ ưu tiên model hiện hành:

- Groq: `openai/gpt-oss-20b` (rẻ/nhanh), `openai/gpt-oss-120b` (mạnh hơn) và `qwen/qwen3.6-27b` (đa ngôn ngữ, giá cao hơn).
- Google: `gemini-3.5-flash-lite` (rẻ/nhanh) và `gemini-3.7-flash` (mạnh nhất trong dòng Flash hiện tại).

Nhân vật đã lưu bằng model cũ vẫn chỉnh sửa được: giao diện giữ model hiện tại và cảnh báo đây không còn là lựa chọn đề xuất, thay vì tự ý đổi model.

Mỗi tin nhắn người dùng tạo các bản ghi `AiRun`. Bộ điều phối chạy từng lượt tuần tự để AI sau nhìn thấy câu trả lời của AI trước và có thể đồng tình hoặc phản biện. Trạng thái đang chờ/đang chạy được frontend đồng bộ từ PostgreSQL; lượt dang dở được tiếp tục khi backend khởi động lại.

Phản hồi AI được bảo vệ khỏi việc lộ suy luận nội bộ ở nhiều lớp: Qwen/Groq yêu cầu ẩn reasoning, Gemini không trả thought parts, và backend lọc các khối `<think>`, `<analysis>` hoặc `<reasoning>` trước khi lưu, trả qua API và đưa vào ngữ cảnh của lượt sau. Nếu provider chỉ trả reasoning mà không có câu trả lời cuối, lượt đó thất bại thay vì tạo một tin nhắn chat.

Mỗi cuộc hội thoại có menu **Xóa cuộc hội thoại** ở sidebar. Đây là xóa mềm: phòng biến mất khỏi danh sách, các lượt AI đang chạy bị hủy, còn lịch sử trong database được giữ để có thể khôi phục.

Tab **Quản lý nhân vật** cho phép tìm kiếm, chỉnh sửa toàn bộ cấu hình và xóa nhân vật. Thao tác xóa là xóa mềm: nhân vật ngừng tham gia các nhóm và lượt chạy mới, trong khi tin nhắn lịch sử vẫn được giữ nguyên.

Nút **Hướng dẫn sử dụng** ở cuối sidebar mở tour tiếng Việt cho người mới. Tour giới thiệu lần lượt phần API key, nhân vật, nhóm chat, lịch sử, khung nhập, điều phối và tìm kiếm; giao diện tự rút gọn trên mobile. Tour chỉ tự chạy một lần trên mỗi trình duyệt bằng `localStorage`, nhưng người dùng luôn có thể bấm nút trợ giúp để xem lại.

Hai tour ngữ cảnh giải thích sâu hơn ngay tại nơi người dùng đang làm việc:

- Form tạo/chỉnh sửa nhân vật có tour 9 bước về vai trò, tính cách, provider, model và thông số sinh câu trả lời. Tour tự gợi ý một lần và có nút **Hướng dẫn** để mở lại.
- Bảng tùy chỉnh cuộc trò chuyện có tour 16 bước. Tour tự chuyển qua chi tiết từng AI, điều phối toàn nhóm và ngữ cảnh chung để giải thích tần suất trả lời, follow-up, nhịp nhắn, giới hạn lượt và bộ nhớ dài hạn. Tour không tự lưu hay thay đổi cấu hình.

Trong panel thành viên của từng phòng, người dùng có thể chỉnh riêng tần suất mở lời và tần suất follow-up của mỗi AI, hoặc gỡ AI khỏi phòng. Mức mở lời `0%` tương đương cấm chat; bộ điều phối vẫn chọn một AI dự phòng nếu tất cả đều ở `0%`. Phòng luôn phải giữ ít nhất một AI đang hoạt động.

Mỗi AI trong từng phòng còn có **nhịp nhắn tin** riêng: **Gọn**, **Tự nhiên** (mặc định), **Chat nhanh** hoặc **Chi tiết**. Một lượt AI có thể được tách thành nhiều bong bóng chat có liên kết metadata; các bong bóng được lưu tuần tự với khoảng nghỉ ngắn và vẫn chỉ tính là một lượt điều phối.

Các lượt AI luôn chạy nối tiếp. Giao diện chỉ hiển thị một AI đang đọc/đang soạn tại một thời điểm; AI kế tiếp chỉ bắt đầu sau khi toàn bộ cụm bong bóng của AI trước đã được lưu, vì vậy nó đọc được đầy đủ câu trả lời vừa xuất hiện trước khi phản hồi.

Khi hội thoại dài, prompt không gửi toàn bộ lịch sử. Backend ưu tiên ít nhất 8 tin gần nhất khi ngân sách cho phép và có thể giữ đến 40 bong bóng ngắn, nhưng tổng phần chat gần đây không vượt khoảng 8.500 ký tự. Tin nhắn riêng lẻ quá dài được rút gọn có đánh dấu. Phần này được kết hợp với tóm tắt dài hạn của phòng, tối đa hai đoạn ký ức liên quan và ký ức riêng của AI đang trả lời. Các tin mới luôn được ưu tiên nếu khác với bản tóm tắt cũ.

Bộ nhớ chỉ được nén sau khi một cụm điều phối kết thúc, giữ lại 16 tin nhắn mới nhất ở dạng nguyên văn và chỉ gọi thêm một request khi phần chưa tóm tắt đạt 20 tin nhắn hoặc khoảng 9.000 ký tự. Mỗi đoạn tóm tắt được lưu cùng khoảng sequence nguồn; dữ kiện, quyết định, câu hỏi còn mở và góc nhìn từng AI được lưu riêng trong PostgreSQL. Nếu thiếu API key hoặc việc tóm tắt lỗi, chat vẫn tiếp tục bằng cửa sổ gần nhất.

Các chế độ điều phối gồm **Tự nhiên**, **Luân phiên**, **Chỉ định** và **Điều phối viên**. Mục **Ngữ cảnh chung** lưu riêng bối cảnh, luật lệ và kiến thức dùng chung; cả ba phần được thêm vào system prompt của mọi AI trong phòng.

## Build production

```bash
npm run build
npm run server:build
```

Frontend đã sử dụng dữ liệu PostgreSQL thật. Xác thực người dùng và hàng đợi nền chuyên dụng vẫn cần được bổ sung trước khi triển khai production nhiều người dùng.
