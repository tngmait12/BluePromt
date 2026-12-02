# Sprint 1 — Task A: Engineering Foundation Report

- **Ngày thực hiện**: 2026-12-01
- **Story liên kết**: `ST-101` (Scaffold & CI)
- **Tham chiếu**: [technology-stack.md](file:///d:/Project/BluePromt/docs/architecture/technology-stack.md), [compatibility-matrix.md](file:///d:/Project/BluePromt/docs/architecture/compatibility-matrix.md)

---

## 1. Phạm vi đã hoàn thành

1. **Next.js App Router + TypeScript strict**:
   - `package.json`, `tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`), `next.config.ts` (security headers cơ bản, `poweredByHeader: false`).
   - `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/api/health/route.ts`.
2. **Tailwind CSS v4 & shadcn/ui**:
   - `postcss.config.mjs` (`@tailwindcss/postcss`), `src/app/globals.css` (`@import 'tailwindcss';`, `tw-animate-css`, `@theme inline`, OKLCH tokens, `prefers-reduced-motion`).
   - `components.json` (`new-york`, `rsc: true`, `lucide`), `src/components/ui/button.tsx`, `sonner` toaster.
3. **Lint, Format, Typecheck & Test**:
   - `eslint.config.mjs` (`next/core-web-vitals`, `next/typescript`), `.prettierrc`, `vitest.config.ts`.
4. **Validation, Error Handling, Logging & Config**:
   - `src/shared/errors/app-error.ts` (`AppError`, `SerializedErrorEnvelope`, `normalizeUnknownError`).
   - `src/shared/logging/logger.ts` (`server-only`, `redactSensitiveText` che API keys & Bearer tokens).
   - `src/shared/config/env.client.ts` & `src/shared/config/env.server.ts` (`server-only`, Zod v4 validation).
5. **Environment & CI**:
   - `.gitignore`, `.env.example` (chỉ chứa tên biến và placeholder), `.github/workflows/ci.yml`, `README.md`.

---

## 2. Ghi nhận Assumed / Pending

- **`OQ-001` (`pnpm`)**: Sử dụng `pnpm` (`v12.25.1` trên máy local) theo đề xuất mặc định (`Assumed`), kèm `pnpm-workspace.yaml` và `--allow-build=esbuild` cho chính sách build script của pnpm v12.
- **`OQ-002` (Git)** & **`OQ-003` (Supabase DB)**: Chưa chạy `git init` hoặc cài Drizzle/Supabase migration ở Task A này (thuộc Task B / `ST-102`).
- **Next.js 16.4.6 Build (`--webpack`)**: `next build` mặc định (Turbopack) gặp lỗi panic trên Windows khi spawn worker PostCSS cho `src/app/globals.css`. Script `build` tạm thời cấu hình `next build --webpack` để build ổn định.
