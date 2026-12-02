# PromptForge

**AI Prompt Engineering & Development Workspace** — kết hợp **Prompt Studio** (phân tích, tối ưu, quản lý phiên bản bất biến và thực thi prompt đa AI provider) và **Development Workspace** (biến ý tưởng phần mềm thành requirements, decisions và đặc tả PRD).

---

## Yêu cầu Hệ thống

- **Node.js**: `>= 20.9.0` (LTS)
- **Package Manager**: `pnpm` (`>= 10` / `12.x`)

---

## Cài đặt & Chạy Local

1. **Cài đặt dependencies**:
   ```bash
   pnpm install --allow-build=esbuild
   ```
2. **Cấu hình biến môi trường**:
   ```bash
   cp .env.example .env.local
   ```
   Điền các giá trị Supabase và AI Provider keys vào `.env.local` (tuyệt đối không commit `.env.local`).
3. **Chạy development server**:
   ```bash
   pnpm dev
   ```
   Truy cập `http://localhost:3000` hoặc kiểm tra health route tại `http://localhost:3000/api/health`.

---

## Scripts chính

- `pnpm dev` — Chạy Next.js dev server với Turbopack.
- `pnpm lint` — Chạy ESLint.
- `pnpm format:check` / `pnpm format` — Kiểm tra / định dạng code với Prettier.
- `pnpm typecheck` — Kiểm tra TypeScript strict (`tsc --noEmit`).
- `pnpm test` — Chạy unit tests với Vitest.
- `pnpm build` — Build production bundle.

---

## Cấu trúc Thư mục (Modular Monolith Foundation)

- `src/app/` — Next.js App Router pages, layouts và API Route Handlers (`/api/health`).
- `src/components/ui/` — UI primitives (`shadcn/ui` + Tailwind CSS v4).
- `src/shared/` — Tiện ích dùng chung: `config/` (`env.client.ts`, `env.server.ts`), `errors/` (`app-error.ts`), `logging/` (`logger.ts` có redaction), `utils/` (`cn.ts`).
- `docs/` — Bộ tài liệu Product, Functional, Architecture, Database, AI Platform, API, Security, Design và Implementation Backlog.
