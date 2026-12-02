# Compatibility Matrix — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày kiểm chứng**: 2026-12-01

---

## 1. Ma trận Tương thích giữa các Thành phần

| Thành phần A | Thành phần B | Yêu cầu tương thích đã xác minh | Rủi ro nếu cấu hình sai | Nguồn xác minh |
| --- | --- | --- | --- | --- |
| **Next.js `16.x`** | **Node.js** | Yêu cầu tối thiểu **Node.js `>= 20.9.0` (LTS)**. Node 18 không còn được hỗ trợ. Local hiện có `v22.14.0` (đạt). | Build/runtime fail nếu chạy trên Node 18. | `nextjs.org` (2026-12-01) |
| **Next.js `16.x`** | **React `19.x`** | React 19 được khuyến nghị chính thức; React 18 bị deprecated trong Next.js 16. | Cảnh báo deprecation và lỗi tương thích hooks/ref mới. | `nextjs.org` (2026-12-01) |
| **React `19.x`** | **Tailwind `v4` + `shadcn/ui`** | `shadcn@latest` hỗ trợ gốc React 19 (không dùng `forwardRef`) và Tailwind v4 CSS-first `@theme`. | Lỗi peer dependency nếu dùng template shadcn cũ. | `ui.shadcn.com` (2026-12-01) |
| **Zod `^4.0.0`** | **React Hook Form `^7.0.0` + `@hookform/resolvers`** | Bắt buộc dùng **`@hookform/resolvers ^5.0.0`**. Bản `3.x` chỉ hỗ trợ Zod v3. | Lỗi TypeScript overload (`Zod3Type`) và lỗi runtime validation. | Docs/issue logs (2026-12-01) |
| **Vercel AI SDK `7.x` (`ai`)** | **Zod `^4.0.0`** | AI SDK hỗ trợ gốc cả Zod v3 và Zod v4 cho `generateText`/`streamText`/`generateObject`/`tool`. Lưu ý đặt `.describe()` / `.meta()` ở cuối chuỗi schema. | Mất metadata mô tả field gửi cho LLM nếu đặt `.describe()` trước `.min()`/`.optional()`. | `ai-sdk.dev` (2026-12-01) |
| **Vercel AI SDK `7.x` (`ai`)** | **`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`** | Đồng bộ cùng major ecosystem của AI SDK v7.x; sử dụng `generateText`, `streamText`, `Output.object()`/`generateObject`. | Lệch interface provider nếu trộn package AI SDK v3/v4 với v7. | `ai-sdk.dev` (2026-12-01) |
| **Drizzle ORM + `postgres` (`postgres.js`)** | **Supabase PostgreSQL (Supavisor)** | Transaction Pooler (port `6543`, dùng cho Vercel serverless runtime) **bắt buộc `{ prepare: false }`**. Direct/Session Pooler (port `5432`) dùng cho `drizzle-kit migrate`. | Lỗi `prepared statement "drizzle_s_1" already exists` khi chạy trên serverless. | `orm.drizzle.team` (2026-12-01) |
| **Next.js `16.x` App Router** | **`@supabase/ssr` + `@supabase/supabase-js`** | Dùng `createBrowserClient` (client) và `createServerClient` với `await cookies()` (server) + `middleware.ts` gọi `supabase.auth.getUser()`. | User bị đăng xuất ngẫu nhiên hoặc lỗi async `cookies()` trong Next.js 16. | `supabase.com` & `nextjs.org` (2026-12-01) |
| **Next.js `16.x` + React `19.x`** | **Vitest `5.x` + Playwright** | Vitest dùng cho unit/integration và sync components; `@playwright/test` dùng cho E2E và async Server Components. | Vitest không thể test trực tiếp async Server Components nếu không có full Next.js server. | `nextjs.org` & `vitest.dev` (2026-12-01) |
| **Next.js `16.x` App Router** | **Inngest (`inngest`) *(V1.1)*** | Serve handler qua `src/app/api/inngest/route.ts` (`GET`, `POST`, `PUT`); local test qua `inngest dev` (`localhost:8288`). | Timeout trên serverless nếu chạy workflow dài đồng bộ thay vì tách step. | `inngest.com` (2026-12-01) |
