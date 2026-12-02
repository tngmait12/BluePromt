# Technology Stack — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày kiểm chứng tài liệu chính thức**: 2026-12-01
- **Trạng thái**: Architecture Baseline (chưa khóa lockfile patch version cho đến bước scaffold)

---

## 1. Mục tiêu và Phạm vi

Xác định bộ công nghệ chuẩn cho **PromptForge** dựa trên Baseline Stack trong Project Contract, kèm nguồn tài liệu chính thức, ngày kiểm tra (`2026-12-01`), và lý do lựa chọn. Không sử dụng package deprecated, beta hoặc preview cho core path.

---

## 2. Stack Chi tiết & Nguồn Xác minh

| Lớp hệ thống | Công nghệ lựa chọn | Dòng phiên bản stable xác minh | Vai trò trong PromptForge | Nguồn chính thức & Ngày kiểm tra |
| --- | --- | --- | --- | --- |
| **Runtime** | Node.js | `>= 20.9.0` (Local đã kiểm tra: `v22.14.0`) | Runtime cho Next.js server, Drizzle migrations và Vitest. | [nextjs.org](https://nextjs.org) (2026-12-01) |
| **Package Manager** | `pnpm` *(Assumed — chờ chốt `OQ-001`)* | Local: `12.25.1` | Quản lý dependencies và lockfile. | Local CLI check (2026-12-01) |
| **App Framework** | Next.js (App Router) | `16.x` stable | SSR, Server Components, Route Handlers, Server Actions, Middleware. | [nextjs.org](https://nextjs.org) (2026-12-01) |
| **UI Library** | React | `19.x` stable | UI rendering, tích hợp gốc với Next.js 16. | [nextjs.org](https://nextjs.org) (2026-12-01) |
| **Language** | TypeScript | `5.x` (`strict: true`) | Type safety toàn hệ thống, cấm `any`. | Project Contract |
| **Styling & UI Kit** | Tailwind CSS + `shadcn/ui` | Tailwind `v4.x` + `shadcn@latest` | CSS-first `@theme`, responsive UI, accessible primitives (không dùng `toast` cũ; dùng `sonner`). | [ui.shadcn.com](https://ui.shadcn.com) (2026-12-01) |
| **Validation & Forms** | Zod + React Hook Form + `@hookform/resolvers` | `zod ^4.0.0`, `react-hook-form ^7.0.0`, `@hookform/resolvers ^5.0.0` | Validation tại mọi ranh giới dữ liệu (API, forms, env, AI structured output). | [ai-sdk.dev](https://ai-sdk.dev) & npm/docs (2026-12-01) |
| **Database** | PostgreSQL (Supabase) | Managed PostgreSQL | Lưu trữ dữ liệu quan hệ, lịch sử bất biến và RLS lớp bổ sung. | [supabase.com](https://supabase.com) (2026-12-01) |
| **ORM & Migrations** | Drizzle ORM + Drizzle Kit + `postgres` (`postgres.js`) | `drizzle-orm` latest stable + `drizzle-kit` | Type-safe SQL queries, reviewable SQL migrations. | [orm.drizzle.team](https://orm.drizzle.team) (2026-12-01) |
| **Authentication** | Supabase Auth (`@supabase/supabase-js` + `@supabase/ssr`) | Latest stable | Xác thực cookie-based SSR cho App Router + Middleware refresh token. | [supabase.com](https://supabase.com) (2026-12-01) |
| **AI Execution Layer** | Vercel AI SDK (`ai`) + `@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google` | `ai` `7.x` stable | Unified streaming/structured generation bọc sau `AIProviderPort` adapter riêng. | [ai-sdk.dev](https://ai-sdk.dev) (2026-12-01) |
| **Unit / Integration Test** | Vitest | `5.x` stable | Kiểm thử domain logic, Zod schemas, authorization, adapter normalization. | [vitest.dev](https://vitest.dev) (2026-12-01) |
| **E2E Test** | Playwright (`@playwright/test`) | Latest stable | Kiểm thử end-to-end luồng người dùng, async Server Components và responsive viewports. | [playwright.dev](https://playwright.dev) / [nextjs.org](https://nextjs.org) (2026-12-01) |
| **Durable Workflow** | Inngest (`inngest`) *(Chỉ thêm ở V1.1 khi cần)* | Latest stable | Điều phối multi-phase workflow bền vững ở V1.1; **không cài ở MVP V1.0**. | [inngest.com](https://www.inngest.com) (2026-12-01) |

---

## 3. Lưu ý Quan trọng về Tránh Package Deprecated / Beta

1. **React 18**: Đã bị deprecate trong Next.js 16 (và sẽ bị bỏ ở Next.js 17) → Bắt buộc dùng **React 19**.
2. **`@supabase/auth-helpers-nextjs`**: Đã bị thay thế bởi **`@supabase/ssr`** → Chỉ dùng `@supabase/ssr` + `@supabase/supabase-js`.
3. **`@hookform/resolvers` v3.x**: Không tương thích với **Zod v4** → Bắt buộc dùng `@hookform/resolvers ^5.0.0`.
4. **shadcn `toast` cũ**: Đã deprecated trong shadcn/ui mới → Dùng **`sonner`**.
5. **Patch version cụ thể**: Không hardcode patch version trước bước `pnpm install`; chỉ khóa dải tương thích trong [compatibility-matrix.md](file:///d:/Project/BluePromt/docs/architecture/compatibility-matrix.md) và ghi nhận exact versions từ `pnpm-lock.yaml` khi scaffold.
