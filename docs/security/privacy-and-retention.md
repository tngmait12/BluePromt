# Privacy, Secret Management & Retention Policy — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [database-design.md](file:///d:/Project/BluePromt/docs/database/database-design.md), [deployment-topology.md](file:///d:/Project/BluePromt/docs/architecture/deployment-topology.md)

---

## 1. Secret Management

1. **Vị trí lưu trữ**: Secrets (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`) chỉ lưu tại `.env.local` (dev, đã gitignore) và Vercel Encrypted Environment Variables (preview/production).
2. **Kiểm tra khởi động**: `env.server.ts` validate các biến bắt buộc bằng Zod; tuyệt đối không import `env.server.ts` từ Client Components (`'use client'`).
3. **Xoay vòng (Rotation)**: Hỗ trợ thay key qua biến môi trường và redeploy không cần sửa code hay schema DB.

---

## 2. Log Redaction Policy

- **Được phép ghi log**: `requestId`, `userId` (UUID), `route`, `taskType`, `providerSlug`, `modelSlug`, `httpStatus`, `normalizedErrorCode`, `latencyMs`, `tokenCount`.
- **Cấm ghi log**:
  - API keys (`sk-*`, `sk-ant-*`, `AIza*`), Bearer tokens, Cookie headers (`sb-*`).
  - Email/PII thô trong error stack, hoặc toàn bộ nội dung prompt/project brief nhạy cảm của user ở mức `info`/`error` trên log tập trung.
- **Cơ chế Redaction**: Tầng logger và `VercelAISDKAdapter` chạy regex redaction tự động đối với các pattern key/token trước khi ghi `console.error` hoặc lưu `provider_request_logs`.

---

## 3. Data Retention & Deletion

| Loại dữ liệu | Chính sách lưu giữ (`Assumed` cho MVP) | Cơ chế xóa |
| --- | --- | --- |
| `prompts`, `prompt_versions`, `projects`, `project_documents` | Lưu giữ cho đến khi user xóa tài khoản hoặc archive | User dùng soft-archive (`archived_at`) trong UX; khi xóa tài khoản (`auth.users` cascade), toàn bộ dữ liệu thuộc `user_id` bị xóa theo FK `ON DELETE CASCADE`. |
| `provider_request_logs` | Giữ tối đa **90 ngày** | Dọn dẹp định kỳ theo `created_at` (chỉ chứa metadata kỹ thuật, không chứa nội dung prompt). |
| `usage_records`, `quota_events` | Giữ phục vụ đối soát chi phí/quota theo chu kỳ tài chính nội bộ (ví dụ 12 tháng) | Xóa hoặc ẩn danh hóa khi xóa tài khoản theo yêu cầu. |
