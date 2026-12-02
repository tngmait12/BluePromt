# Dependency Map, Critical Path & Integration Risks — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01

---

## 1. Critical Path (Đường găng triển khai MVP)

```mermaid
flowchart LR
    P0["Pre-Sprint-1: Chốt OQ-001 (pnpm) & OQ-003 (Supabase Dev)"] --> ST101["ST-101: Scaffold & CI"]
    ST101 --> ST102["ST-102: Drizzle + RLS + Migrations"]
    ST102 --> ST103["ST-103: Supabase SSR Auth"]
    ST102 --> ST301["ST-301: AIProviderPort + Adapters"]
    ST103 --> ST104["ST-104: App Shell"]
    ST104 --> ST201["ST-201: Prompt Input & Variables"]
    ST201 --> ST302["ST-302: Execute Prompt SSE"]
    ST301 --> ST302
    ST302 --> ST303["ST-303: Usage & Quota"]
    ST301 --> ST401["ST-401: Project & Requirements"]
    ST401 --> ST402["ST-402: Clarification & Decisions"]
    ST402 --> ST501["ST-501: Context & Stale"]
    ST501 --> ST502["ST-502: PRD Generation"]
    ST502 --> ST601["ST-601: Mobile/A11y Polish"]
    ST601 --> ST701["ST-701: Security & Beta Gate"]
```

---

## 2. Integration Risks & Biện pháp Giảm thiểu

| Risk ID | Rủi ro tích hợp | Tác động | Giảm thiểu |
| --- | --- | --- | --- |
| `IR-01` | `postgres.js` lỗi prepared statement trên Supabase Transaction Pooler (port `6543`) | Runtime DB crash trên Vercel | Cấu hình `{ prepare: false }` cho `DATABASE_URL` và `DIRECT_URL` (port `5432`) cho `drizzle-kit migrate` ngay ở `ST-102`. |
| `IR-02` | Lệch kiểu giữa Zod v4 và `@hookform/resolvers` hoặc AI SDK `Output.object()` | Lỗi typecheck hoặc mất `.describe()` metadata | Khóa `@hookform/resolvers ^5.0.0` và đặt `.describe()` ở cuối chuỗi Zod (`compatibility-matrix.md`). |
| `IR-03` | OpenAI `strict: true` JSON Schema từ chối schema có `z.record()` hoặc optional không tương thích | Lỗi `400` từ OpenAI API | Dùng `z.object()` tường minh, test `ST-301` với cả 3 provider thật trước khi đóng Sprint 3. |
| `IR-04` | SSE Stream bị buffer hoặc không hủy kịp khi user nhấn Cancel trên Vercel | Tốn token thừa / UX chậm | Dùng `ReadableStream` chuẩn với `AbortController` truyền thẳng xuống AI SDK `abortSignal`. |
| `IR-05` | Lệch giữa Drizzle schema và Supabase RLS policies | Lộ dữ liệu hoặc chặn nhầm owner | Quản lý RLS trong custom SQL migrations và chạy `SEC-02` trong CI sau mỗi migration. |
