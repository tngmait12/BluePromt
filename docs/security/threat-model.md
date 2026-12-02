# Threat Model (STRIDE) & Risk Register — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Lưu ý tuân thủ**: Tài liệu này **không đưa ra tuyên bố đạt chứng nhận hay tuân thủ tiêu chuẩn** (SOC 2, ISO 27001, GDPR) do chưa có kiểm toán độc lập thực tế.

---

## 1. Phân tích Mối đe dọa theo STRIDE

| Threat ID | Nhóm STRIDE | Mối đe dọa cụ thể | Asset | Severity | Likelihood | Impact | Owner | Mitigation chính |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `THR-01` | **Spoofing** | Giả mạo session hoặc đánh cắp cookie truy cập trái phép | `AST-01` | High | Low | High | Backend / Auth Lead | Dùng `@supabase/ssr` HttpOnly/Secure cookies, HTTPS bắt buộc, refresh token qua middleware. |
| `THR-02` | **Elevation of Privilege / Info Disclosure** | **Broken Access Control / IDOR**: User A đoán/thay `promptId`/`projectId` của User B | `AST-02`, `AST-03` | Critical | Medium | Critical | Backend Lead | Server-side ownership check (`WHERE user_id = session.user.id`) + PostgreSQL RLS + cross-user automated tests (`SEC-01`). |
| `THR-03` | **Information Disclosure** | **Secret Leakage**: Lộ `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_*` qua client bundle, API response hoặc logs | `AST-04` | Critical | Low | Critical | Security / Infra | Server-only `env.server.ts`, không dùng tiền tố `NEXT_PUBLIC_`, không lưu key trong DB, log redaction filter. |
| `THR-04` | **Tampering / Elevation** | **Prompt Injection**: User input, project brief hoặc retrieved context lừa model bỏ qua system prompt / đổi trạng thái `Confirmed` | `AST-05`, `AST-07` | High | High | Medium | AI Engineer | Cô lập untrusted data bằng delimiters rõ ràng; hệ thống không cho AI tự gọi side-effect tool hoặc tự đổi `Decision.status` (`BR-001`, `BR-008`). |
| `THR-05` | **Tampering / Info Disclosure** | **XSS từ AI Output / User Markdown**: AI sinh `<script>` hoặc `javascript:` link render trên UI | `AST-01`, `AST-05` | High | Medium | High | Frontend Lead | Không dùng `dangerouslySetInnerHTML` thô; render Markdown qua parser an toàn có sanitize HTML/URL + CSP headers. |
| `THR-06` | **Tampering** | **CSRF / SQL Injection**: Form giả mạo hoặc chèn SQL qua tham số tìm kiếm | `AST-02`, `AST-03` | High | Low | High | Backend Lead | SameSite cookies + Origin check cho mutations; Drizzle parameterized queries (không nối chuỗi SQL). |
| `THR-07` | **Tampering / Info Disclosure** | **SSRF / Unsafe File Processing**: User chèn URL nội bộ hoặc upload file độc hại | `TB-2` | Medium | Low | High | Backend Lead | MVP chỉ nhận **text-only** (không fetch URL tự do từ user input, không upload file nhị phân). |
| `THR-08` | **Denial of Service** | **Abuse, Spam & Denial of Wallet**: Gửi hàng loạt request `Execute Prompt` làm cạn kiệt quota/tiền API | `AST-06`, `AST-04` | High | High | High | Backend / Infra | `QuotaGuard` theo `userId` trước khi gọi AI, `Idempotency-Key`, giới hạn độ dài input và `maxOutputTokens`. |
| `THR-09` | **Tampering / DoS** | **Provider Response Injection / Malformed Output**: AI trả JSON sai cấu trúc hoặc chứa payload độc hại | `AST-05` | Medium | Medium | Medium | AI Engineer | Bắt buộc parse Zod `safeParse()` ở server trước khi lưu DB; giới hạn `maxRetries <= 2`. |
| `THR-10` | **Repudiation / Tampering** | **Workflow Replay / Duplicate Execution / Unauthorized Side Effect**: Double-click hoặc replay request gây chạy AI 2 lần hoặc approve phase sai thứ tự | `AST-02`, `AST-06` | Medium | Medium | Medium | Backend Lead | `Idempotency-Key` header, immutable `prompt_versions`, DAG & prerequisite check (`BR-002`), Consent Gate tường minh (`BR-007`). |
| `THR-11` | **Information Disclosure** | **Sensitive Data in Logs / Traces**: Raw prompt, PII hoặc headers lọt vào stdout/telemetry | `AST-02`, `AST-04` | Medium | Medium | Medium | Platform / QA | Structured logger chỉ ghi metadata (`requestId`, `userId`, `errorCode`, `latencyMs`), redaction pattern cho tokens/keys. |

---

## 2. Rủi ro Chấp nhận Tạm thời (Accepted Temporary Risks — `Assumed` cho MVP V1.0)

1. **`RISK-ACC-01` — PostgreSQL-based Quota thay cho Edge Redis Rate Limiter (`THR-08`)**:
   - *Lý do*: Tránh thêm dịch vụ Redis ngoài trong MVP (`ADR-0005`).
   - *Rủi ro còn lại*: Dưới burst traffic cực lớn đồng thời từ một user, độ trễ kiểm tra DB có thể cho phép lọt vài request sát ngưỡng.
   - *Kế hoạch giảm thiểu*: Dùng atomic `UPDATE ... WHERE used < limit` trong PostgreSQL và bổ sung Redis edge limiter ở V1.1 nếu lưu lượng tăng.
2. **`RISK-ACC-02` — Chỉ hỗ trợ Text-only Input trong MVP (`THR-07`)**:
   - *Lý do*: Loại bỏ hoàn toàn bề mặt tấn công file parser/SSRF ở V1.0.
   - *Tác động*: Người dùng chưa upload được PDF/DOCX trực tiếp (đã chuyển sang V1.2+).
