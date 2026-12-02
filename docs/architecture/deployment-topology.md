# Deployment Topology (MVP) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [system-architecture.md](file:///d:/Project/BluePromt/docs/architecture/system-architecture.md), [compatibility-matrix.md](file:///d:/Project/BluePromt/docs/architecture/compatibility-matrix.md)

---

## 1. Kiến trúc Triển khai MVP (Vercel + Supabase)

```mermaid
flowchart LR
    U["User Browser (Desktop / Tablet / Mobile)"] -->|HTTPS| V_EDGE["Vercel Edge / Middleware (Supabase Auth Refresh)"]
    V_EDGE --> V_APP["Vercel Serverless (Next.js 16 App Router + AI Adapters)"]
    V_APP -->|Port 6543 Transaction Pooler, prepare: false| SB_DB["Supabase PostgreSQL + RLS"]
    V_APP -->|HTTPS| SB_AUTH["Supabase Auth"]
    V_APP -->|Server-only HTTPS + API Keys| AI_VENDORS["OpenAI / Anthropic / Gemini APIs"]
    CI["CI / Migration Runner"] -->|Port 5432 Direct/Session| SB_DB
```

---

## 2. Phân tách Môi trường & Biến Môi trường (Environment Boundaries)

| Biến môi trường | Phạm vi | Mục đích | Lưu ý bảo mật |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | URL kết nối Supabase project | Public an toàn |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(hoặc Publishable Key)* | Client + Server | Key công khai cho Supabase Auth client | Public an toàn (được bảo vệ bởi Auth & RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Tác vụ quản trị nội bộ nếu cần | Tuyệt đối không có tiền tố `NEXT_PUBLIC_` |
| `DATABASE_URL` | **Server-only** | Transaction Pooler (port `6543`) cho runtime app | Bắt buộc `{ prepare: false }` trong `postgres.js` |
| `DIRECT_URL` | **CI / CLI-only** | Direct/Session connection (port `5432`) cho `drizzle-kit migrate` | Không đưa vào client bundle |
| `OPENAI_API_KEY` | **Server-only** | Gọi OpenAI qua `@ai-sdk/openai` | Chỉ đọc trong `env.server.ts` |
| `ANTHROPIC_API_KEY` | **Server-only** | Gọi Anthropic qua `@ai-sdk/anthropic` | Chỉ đọc trong `env.server.ts` |
| `GOOGLE_GENERATIVE_AI_API_KEY` | **Server-only** | Gọi Gemini qua `@ai-sdk/google` | Chỉ đọc trong `env.server.ts` |
| `INNGEST_DEV` / `INNGEST_SIGNING_KEY` | **Server-only (V1.1)** | Durable workflows khi kích hoạt ở V1.1 | Chưa dùng ở MVP V1.0 |

---

## 3. Quy trình Môi trường (Environments)

1. **Local Development**:
   - Next.js dev server (`Turbopack`), Node `>= 20.9.0`.
   - Kết nối Supabase Cloud dev project hoặc Supabase Local CLI (`OQ-003` đang `Pending`).
2. **Preview / Staging (Vercel Preview Deployments)**:
   - Tự động build cho mỗi PR; chạy `lint`, `typecheck`, `vitest` trước khi merge.
3. **Production (Vercel + Supabase Production)**:
   - Migration chạy có kiểm soát (`drizzle-kit migrate`) qua `DIRECT_URL` trước hoặc đồng bộ khi release.
   - Không sửa schema production thủ công.
   - Tách biệt hoàn toàn API keys và database giữa môi trường Dev/Preview và Production.
