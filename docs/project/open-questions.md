# Open Questions — PromptForge

- **Cập nhật lần cuối**: 2026-12-01
- **Quy ước trạng thái**: `Confirmed` | `Assumed` | `Pending` | `Rejected` (không tự ý chuyển `Assumed`/`Pending` sang `Confirmed` khi chưa có xác nhận từ người dùng/PO).

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Tổng hợp toàn bộ câu hỏi mở, quyết định đang chờ (`Pending`) và giả định cần xác nhận trước khi bước vào phase thiết kế kiến trúc chi tiết (ADR) và scaffold mã nguồn cho PromptForge.

### Phạm vi
Áp dụng cho giai đoạn khởi tạo dự án từ trạng thái repository rỗng.

---

## 2. Danh sách Open Questions

| ID | Chủ đề | Câu hỏi cần chốt | Trạng thái | Tác động nếu chưa chốt | Đề xuất tạm thời (nếu cần) |
| --- | --- | --- | --- | --- | --- |
| **OQ-001** | Package Manager | Dự án dùng `pnpm` (`12.25.1` đã cài sẵn) hay `npm` (`10.9.2`) làm package manager chuẩn? | `Pending` | Ảnh hưởng đến lockfile, scripts và cấu hình CI/Vercel build. | Đề xuất `pnpm` vì nhanh, strict dependency resolution và đã có sẵn trên máy. |
| **OQ-002** | Git Repository | Có khởi tạo Git ngay ở phase scaffold và dự kiến đẩy lên remote nào (GitHub/GitLab/khác)? | `Pending` | Chưa có VCS để review diff và bảo vệ lịch sử thay đổi. | Khởi tạo `git init` local với branch `main` khi bắt đầu scaffold. |
| **OQ-003** | Supabase Environment | Giai đoạn phát triển ban đầu dùng Supabase Cloud project riêng (dev) hay Supabase Local CLI (Docker)? | `Pending` | Ảnh hưởng đến cách chạy migration, Auth callback URL và RLS testing. | Cần xác nhận để thiết lập `.env.example` và Drizzle connection. |
| **OQ-004** | MVP Scope & Thứ tự triển khai | Phase triển khai tính năng đầu tiên tập trung xây dựng **Prompt Studio** trước, **Development Workspace** trước, hay làm một vertical slice kết nối cả hai? | `Pending` | Quyết định cấu trúc domain, schema ưu tiên và kế hoạch sprint. | Chưa giả định; chờ PO chọn hướng MVP. |
| **OQ-005** | AI Provider Keys & Mô hình mặc định | Trong môi trường dev/staging, hệ thống dùng server-managed API keys (BYOK của hệ thống), cho phép user nhập key riêng (BYOK của user - cần mã hóa server-side), hay hỗ trợ cả hai? | `Pending` | Ảnh hưởng trực tiếp đến schema bảo mật, luồng execution và UX ban đầu. | Mặc định an toàn cho MVP: server-managed keys cho các provider đã cấu hình ở server. |
| **OQ-006** | Ngôn ngữ giao diện (UI Locale) | Giao diện người dùng (UI copy) của PromptForge hỗ trợ tiếng Việt, tiếng Anh, hay đa ngôn ngữ (i18n) ngay từ đầu? | `Pending` | Ảnh hưởng đến routing/i18n setup và copywriting trong UI. | Tài liệu đặc tả dùng tiếng Việt theo contract; UI locale cần PO xác nhận. |
| **OQ-007** | Public vs Authenticated Access | Người dùng chưa đăng nhập có được dùng thử Prompt Studio (sandbox/local hoặc giới hạn lượt) hay bắt buộc đăng nhập qua Supabase Auth ngay? | `Pending` | Ảnh hưởng đến middleware auth, rate limiting và data ownership model. | Cần chốt trước khi thiết kế luồng Auth và route protection. |

---

## 3. Ghi chú về Kiểm chứng Tài liệu Kỹ thuật

- Trước khi khóa bất kỳ package version hoặc API nào trong phase tiếp theo, cần thực hiện bước kiểm tra tài liệu chính thức (Next.js, Drizzle ORM, Supabase Auth/SSR, Vercel AI SDK, OpenAI/Anthropic/Gemini SDKs, Vitest, Playwright) và ghi nhận nguồn + ngày kiểm tra vào ADR.
- Nếu môi trường thực thi không có quyền truy cập web tại thời điểm đó, các version/API chưa đối chiếu sẽ được đánh dấu là `Pending` / cần xác minh, tuyệt đối không suy đoán.
