# Sprint 1 — Task B: Database, Migrations, RLS & Authentication Report

- **Ngày thực hiện**: 2026-12-01
- **Stories liên kết**: `ST-102` (Drizzle + RLS + Migrations), `ST-103` (Supabase SSR Auth)
- **Tham chiếu**: [database-design.md](file:///d:/Project/BluePromt/docs/database/database-design.md), [rls-policy-matrix.md](file:///d:/Project/BluePromt/docs/database/rls-policy-matrix.md), [compatibility-matrix.md](file:///d:/Project/BluePromt/docs/architecture/compatibility-matrix.md)

---

## 1. Thành phần đã triển khai

1. **Drizzle ORM & PostgreSQL Connection**:
   - `drizzle.config.ts` dùng `DIRECT_URL` (port `5432`) cho migrations.
   - `src/infrastructure/db/client.ts` dùng `DATABASE_URL` với `{ prepare: false }` tương thích Supabase Transaction Pooler (port `6543`).
   - Schema MVP (28 bảng) trong `src/infrastructure/db/schema/` (`identity.ts`, `prompts.ts`, `ai-catalog.ts`, `executions.ts`, `workspace.ts`, `quotas.ts`, `index.ts`), tránh circular FK bằng `latest_version_number` trên `prompts` và `project_documents`.
2. **Ordered Migrations & RLS Policies**:
   - `drizzle/0000_vengeful_cloak.sql` (generated bởi `drizzle-kit generate`).
   - `drizzle/0001_rls_policies_and_triggers.sql` (tracked trong `drizzle/meta/_journal.json`):
     - FK `user_profiles.id -> auth.users(id) ON DELETE CASCADE`.
     - Trigger `handle_new_auth_user()` tự đồng bộ `user_profiles`, `user_preferences`, `usage_quotas` khi đăng ký.
     - Immutability triggers chặn `UPDATE`/`DELETE` trên `prompt_versions`, `decision_history`, `clarification_answers`, `document_versions`, `quota_events`.
     - Bật RLS trên 100% (28/28) bảng theo đúng `rls-policy-matrix.md`, không dùng policy `USING (true)`.
3. **Catalog Seed**:
   - `src/infrastructure/db/seed.ts` (chỉ seed `ai_providers` với `secret_env_var_name`, `ai_models`, `ai_model_capabilities`, `ai_task_configs`, `prompt_templates`; không chứa dữ liệu cá nhân hay API key).
4. **Supabase SSR Auth & Authorization Guards**:
   - `src/infrastructure/supabase/client.ts` (public browser client), `server.ts` (cookie-based SSR), `middleware.ts` + `src/middleware.ts`.
   - `src/modules/identity/application/auth-guards.ts`: `requireAuthenticatedUser()` (`getUser()` server-verified) và `assertResourceOwnership()`.
   - Routes & UI: `/auth` (Email/Password + Google OAuth), `/auth/callback`, `POST /api/auth/logout`, `GET /api/me`, `PATCH /api/me/preferences`, `/dashboard`.

---

## 2. Trạng thái Migration & Environment

- **Chưa chạy `pnpm db:migrate` và `pnpm db:seed` lên database thực tế** vì chưa có `.env.local` chứa `DIRECT_URL` / `DATABASE_URL` của local/dev Supabase (`OQ-003` đang `Pending`).
- Khi có `.env.local` hợp lệ trỏ tới Supabase local/dev, chạy theo thứ tự:
  1. `pnpm db:migrate`
  2. `pnpm db:seed`
