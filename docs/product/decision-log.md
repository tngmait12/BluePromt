# Product Decision Log — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Quy ước trạng thái**:
  - `Confirmed`: Đã được người dùng/PO duyệt.
  - `Assumed`: Giả định/đề xuất mặc định tạm thời, cần ghi lý do và tác động; chưa được tự đổi thành `Confirmed`.
  - `Pending`: Còn chờ quyết định từ người dùng/PO.
  - `Rejected`: Đã xem xét và không lựa chọn.

---

## 1. Quyết định đã xác nhận (`Confirmed`)

| ID | Quyết định | Nội dung | Nguồn xác nhận |
| --- | --- | --- | --- |
| `DEC-C-001` | Hai trải nghiệm cốt lõi | PromptForge gồm Prompt Studio và Development Workspace. | Project Contract |
| `DEC-C-002` | Prompt processing | Vừa tạo/tối ưu prompt (`Generate Prompt`) vừa thực thi prompt (`Execute Prompt`) trong ứng dụng. | Project Contract |
| `DEC-C-003` | Đối tượng người dùng | Phục vụ cả general users và technical users. | Project Contract |
| `DEC-C-004` | Nền tảng | Responsive web cho desktop, tablet và mobile. | Project Contract |
| `DEC-C-005` | Chiến lược AI provider | Multi-provider (OpenAI, Anthropic, Gemini) với Vercel AI SDK kết hợp adapter riêng. | Project Contract |
| `DEC-C-006` | Kiến trúc & Bảo mật nền tảng | Modular monolith; business logic độc lập UI/provider; TypeScript strict + Zod; server-only secrets; server-side authZ + RLS; không code execution/deploy trong MVP. | Project Contract & Product Spec Request |

---

## 2. Giả định đề xuất mặc định (`Assumed`)

| ID | Chủ đề | Đề xuất mặc định | Lý do | Tác động nếu thay đổi |
| --- | --- | --- | --- | --- |
| `DEC-A-001` | Experience Mode mặc định | Người dùng mới mặc định vào `general` mode và có thể chuyển sang `technical` mode trong Preferences hoặc thanh công cụ. | Tránh làm choáng ngợp general users ngay lần đầu dùng, trong khi technical users chuyển đổi chỉ với 1 thao tác. | Chỉ thay đổi giá trị mặc định trong `user_profiles` hoặc thêm bước chọn khi onboarding. |
| `DEC-A-002` | Quản lý API Key trong MVP | MVP V1.0 sử dụng **server-managed API keys** kèm quota/rate limit theo user; **BYOK** (user tự nhập key) hoãn sang V1.2+. | Giảm rủi ro bảo mật (quản lý/mã hóa key người dùng) và hạ rào cản trải nghiệm cho general users khi dùng thử. | Nếu bắt buộc BYOK ngay V1.0, cần bổ sung encryption-at-rest (KMS/envelope encryption) và UI quản lý key. |
| `DEC-A-003` | Yêu cầu xác thực khi truy cập | Bắt buộc đăng nhập qua Supabase Auth trước khi tạo/lưu/chạy prompt hoặc project. | Đảm bảo mọi tài nguyên và chi phí AI đều gắn với `user_id` để áp dụng ownership, quota và ngăn lạm dụng API. | Nếu muốn cho dùng thử ẩn danh, cần thiết kế thêm guest session + rate limit theo IP/captcha (không tự ý bypass). |
| `DEC-A-004` | Ngôn ngữ giao diện mặc định | Giao diện hỗ trợ tiếng Việt làm mặc định ban đầu (hoặc song ngữ cơ bản `vi`/`en` qua từ điển cấu trúc sẵn), giữ identifiers/code bằng tiếng Anh. | Phù hợp với đặc tả tiếng Việt hiện tại, nhưng cấu trúc i18n-ready để mở rộng không phải viết lại UI. | Cần chốt rõ `OQ-006` trước khi triển khai UI copy. |
| `DEC-A-005` | Ngưỡng mục tiêu Success Metrics | Các ngưỡng trong `success-metrics.md` (ví dụ TTFE < 5 phút, Execution Success >= 98%) là mốc giả định nội bộ. | Chưa có dữ liệu vận hành thực tế và không bịa số liệu thị trường. | Sẽ hiệu chỉnh sau 2–4 tuần vận hành MVP thực tế. |

---

## 3. Quyết định đang chờ (`Pending`)

Tham chiếu chi tiết tại [open-questions.md](file:///d:/Project/BluePromt/docs/project/open-questions.md):
- `OQ-001`: Chọn package manager chuẩn (`pnpm` vs `npm`).
- `OQ-002`: Khởi tạo Git và cấu hình remote repository.
- `OQ-003`: Môi trường Supabase dev (Cloud project vs Local CLI).
- `OQ-004`: Thứ tự ưu tiên triển khai vertical slice trong MVP.
- `OQ-005`: Xác nhận cuối cùng cho cơ chế API key (server-managed vs BYOK).
- `OQ-006`: Xác nhận ngôn ngữ UI (`vi`, `en`, hoặc i18n).
- `OQ-007`: Xác nhận chính sách truy cập (bắt buộc đăng nhập vs guest sandbox).

---

## 4. Phương án đã loại bỏ (`Rejected`)

| ID | Phương án xem xét | Trạng thái | Lý do loại bỏ |
| --- | --- | --- | --- |
| `DEC-R-001` | Kiến trúc Microservices ngay từ đầu | `Rejected` | Tăng độ phức tạp vận hành, deployment và giao tiếp mạng không cần thiết khi chưa có số liệu tải thực tế; vi phạm nguyên tắc modular monolith trong Project Contract. |
| `DEC-R-002` | Cho phép Code Execution & Auto-Deploy trong MVP V1.0 | `Rejected` | Rủi ro bảo mật cao (sandbox escape, RCE, lộ secrets), chi phí hạ tầng lớn và ngoài phạm vi xác nhận của MVP. |
| `DEC-R-003` | Gọi trực tiếp AI Provider API từ trình duyệt (Client-side SDK) | `Rejected` | Làm lộ API keys/secrets ra client bundle hoặc network inspector, vi phạm tuyệt đối nguyên tắc bảo mật. |
| `DEC-R-004` | Đánh đồng `Generate Prompt`, `Execute Prompt` và `Execute Workflow` thành một thao tác mờ | `Rejected` | Gây nhầm lẫn cho người dùng về chi phí token, trạng thái lưu phiên bản và quyền kiểm soát; làm mất khả năng đánh giá/chỉnh sửa prompt trước khi chạy. |
| `DEC-R-005` | Ghi đè trực tiếp prompt cũ khi tối ưu hoặc chỉnh sửa | `Rejected` | Mất lịch sử tiến hóa của prompt và không thể đối chiếu lại kết quả `ExecutionRun` cũ. |
