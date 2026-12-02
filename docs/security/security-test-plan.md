# Security Test Plan — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [threat-model.md](file:///d:/Project/BluePromt/docs/security/threat-model.md), [acceptance-criteria.md](file:///d:/Project/BluePromt/docs/requirements/acceptance-criteria.md)

---

## 1. Automated Security Test Cases (`SEC-*`)

| Test ID | Mục tiêu kiểm thử | Threat liên kết | Loại test | Kết quả kỳ vọng |
| --- | --- | --- | --- | --- |
| `SEC-01` | **Unauthenticated Access**: Gọi mọi `/api/**` bảo vệ không có session cookie | `THR-01` | Integration (Vitest/Playwright) | Trả `401 AUTH_REQUIRED`. |
| `SEC-02` | **IDOR / Cross-User Access**: User A đọc/sửa/execute/export `promptId` hoặc `projectId` của User B | `THR-02` | Integration (Vitest) + RLS Test | Server trả `403`/`404`; truy vấn trực tiếp qua Supabase client của User A trả 0 dòng. |
| `SEC-03` | **Secret Bundle & Response Scan**: Kiểm tra build output `.next/static/**` và API responses | `THR-03` | CI Script / Unit Test | Không chứa `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. |
| `SEC-04` | **Log Redaction**: Giả lập provider error chứa chuỗi `sk-test-secret-123` | `THR-11` | Unit Test (`VercelAISDKAdapter`) | Log và `NormalizedAIError` trả về đã che `[REDACTED]`, không lộ key. |
| `SEC-05` | **Prompt Injection & Untrusted Data Isolation**: Truyền biến chứa `"Ignore previous instructions"` | `THR-04` | Unit Test (Prompt Builder) | Payload nằm trong vùng delimiter untrusted `user` message; `systemInstruction` giữ nguyên. |
| `SEC-06` | **AI Output Schema Tampering**: Mock AI trả JSON thiếu field / sai kiểu / thừa script | `THR-09` | Unit Test (Zod Validation) | `safeParse()` thất bại, trả `INVALID_AI_STRUCTURED_OUTPUT`, không ghi DB. |
| `SEC-07` | **XSS Sanitization**: Render AI output chứa `<script>alert(1)</script>` và `[link](javascript:alert(1))` | `THR-05` | Component / E2E (Playwright) | Script không thực thi; URL `javascript:` bị loại bỏ. |
| `SEC-08` | **Quota & Idempotency Enforcement**: Gửi vượt quota hoặc gửi 2 request trùng `Idempotency-Key` | `THR-08`, `THR-10` | Integration Test | Request vượt quota trả `429 QUOTA_EXCEEDED`; trùng `Idempotency-Key` không gọi AI lần 2. |
| `SEC-09` | **Immutability & Decision Integrity**: Thử `UPDATE` `prompt_versions` hoặc chuyển `Assumed -> Confirmed` tự động | `THR-10` | DB / Domain Unit Test | DB từ chối `UPDATE` `prompt_versions`; domain/API không tự nâng `Assumed` thành `Confirmed`. |
