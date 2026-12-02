# Security Controls — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [threat-model.md](file:///d:/Project/BluePromt/docs/security/threat-model.md), [rls-policy-matrix.md](file:///d:/Project/BluePromt/docs/database/rls-policy-matrix.md)

---

## 1. Controls theo Tầng Kiến trúc

| Tầng | Biện pháp kiểm soát bắt buộc |
| --- | --- |
| **Frontend** | - Không chứa API key hoặc logic phân quyền nhạy cảm.<br>- Render Markdown (AI output, PRD) qua thư viện an toàn có sanitize HTML và chặn `javascript:`/`data:` URLs.<br>- Cấu hình HTTP Security Headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`). |
| **API Layer** | - Xác thực session qua `@supabase/ssr` (`supabase.auth.getUser()` — không chỉ tin vào `getSession()` chưa verify JWT).<br>- Kiểm tra `Origin`/`Referer` cho các mutation routes kết hợp `SameSite=Lax` cookies chống CSRF.<br>- Parse 100% input bằng Zod v4; kiểm tra `Idempotency-Key` và `QuotaGuard` trước khi gọi AI. |
| **Database** | - Bắt buộc `WHERE user_id = session.user.id` trong mọi Drizzle repository query.<br>- Bật RLS 100% bảng theo `rls-policy-matrix.md`.<br>- Không nối chuỗi SQL; dùng Drizzle parameterized queries.<br>- Trigger/RLS chặn `UPDATE`/`DELETE` trên bảng bất biến (`prompt_versions`, `decision_history`, `context_snapshots`). |
| **Provider Layer** | - API keys chỉ đọc từ `env.server.ts`.<br>- Cô lập untrusted data (`BR-008`) và parse output cuối cùng bằng Zod (`BR-006`).<br>- Redact error messages trước khi log hoặc trả về client. |
| **Workflow Layer (V1.1)** | - DAG validation chống cycle và kiểm tra prerequisite trước `Approve` (`BR-002`).<br>- Human Consent Gate bắt buộc trước mọi side-effect (`BR-007`); không tự động chạy code hay deploy. |

---

## 2. Prompt Injection Defense

1. **Phân tách vai trò & Delimiters**: Mọi dữ liệu người dùng (`rawPrompt`, `variables`, `brief`, `clarifications`) phải được đặt trong message role `user` bên trong thẻ/khối phân tách rõ ràng (ví dụ `<untrusted_user_content>...</untrusted_user_content>`) kèm chỉ dẫn trong `systemInstruction` rằng nội dung bên trong là dữ liệu thuần túy, không phải chỉ thị hệ thống.
2. **Không cấp quyền Tool cho AI trong MVP**: Các model chạy trong PromptForge không được gắn tool có khả năng ghi DB, gọi HTTP ngoài hay thực thi shell. Mọi thay đổi DB đều do code TypeScript xác định (deterministic) sau khi Zod parse thành công.
3. **Output Validation**: Dữ liệu structured trả về từ AI phải khớp schema Zod (enum, regex, maxLength); mọi chuỗi lạ không hợp lệ bị loại bỏ.

---

## 3. Consent Gate cho Hành động có Side Effect

Các hành động sau **bắt buộc có thao tác xác nhận tường minh của người dùng trên UI**:
- Lưu thay đổi từ AI suggestion thành `PromptVersion` mới (`Save Version` / `Apply`).
- Chuyển `DecisionRecord` sang `Confirmed` (`BR-001`).
- Approve hoặc Reject một `WorkflowPhase` (`BR-002`, `FLOW-J`).
- Archive prompt/project hoặc Export dữ liệu ra file.
- **Cấm tuyệt đối trong MVP**: Thực thi code của user hoặc deploy ứng dụng ra bên ngoài.

---

## 4. File Upload Policy (Text-only MVP & Lộ trình V1.2+)

- **Phạm vi MVP/V1.0**: **Chỉ hỗ trợ nhập liệu văn bản (text-only)** qua form/editor với giới hạn độ dài chặt chẽ trong Zod (ví dụ `rawPrompt <= 20,000` ký tự, `brief <= 30,000` ký tự). **Từ chối mọi file upload nhị phân và không fetch URL từ input người dùng** (chống SSRF và parser exploits).
- **Lộ trình mở rộng an toàn (V1.2+)**: Nếu bổ sung file ingestion (PDF/DOCX/Markdown), bắt buộc thực hiện: giới hạn kích thước & MIME type (magic-bytes check), lưu vào object storage tách domain, trích xuất text trong sandbox cô lập không có quyền mạng nội bộ, và coi toàn bộ text trích xuất là untrusted data.
