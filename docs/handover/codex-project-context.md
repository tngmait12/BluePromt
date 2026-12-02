# PromptForge — Bối cảnh dự án cho Codex

Ngày audit 02/12/2026 (Asia/Saigon). Mốc đối chiếu là commit `ecf8d57` trên `main`. Xem kết quả kiểm tra trong [audit](antigravity-to-codex-audit.md) và điều kiện chuyển giao trong [readiness](prompt-17-readiness.md).

## Sản phẩm và trạng thái quyết định

| Trạng thái | Nội dung | Nguồn |
| --- | --- | --- |
| Confirmed | Prompt Studio phân tích, tối ưu, đánh giá, quản lý phiên bản, lưu, export và thực thi prompt. Development Workspace chuyển ý tưởng thành requirements/specifications, roadmap và chuỗi prompt liên kết ngữ cảnh theo phase. | Chỉ dẫn người dùng và `docs/product/product-specification.md` §1, §4 |
| Confirmed | Prompt processing gồm generate và execute. Audience gồm người dùng phổ thông và người làm kỹ thuật. Responsive web cho desktop, tablet và mobile. Chiến lược AI là multi-provider. | Chỉ dẫn người dùng và `DEC-C-001`–`005` trong `docs/product/decision-log.md` |
| Confirmed cho Prompt 17 | Yêu cầu kiểm tra quyền và quota ở server, dùng key do server quản lý trong MVP và chỉ tính cost khi có pricing config đã xác minh. | Chỉ dẫn người dùng, mục 6 |
| Assumed | General/Guided mặc định, auth-first, locale Việt hoặc song ngữ và ngưỡng success metrics là giả định trong decision log. Code hiện dùng general mặc định, bảo vệ các màn hình nghiệp vụ và có giao diện chủ yếu tiếng Việt. Baseline công nghệ và Vercel + Supabase là định hướng được đề xuất. | `DEC-A-001`–`005`, `docs/architecture/deployment-topology.md` |
| Pending | OQ-001–007 vẫn ghi Pending trong tài liệu. Repo thực tế dùng pnpm và GitHub remote. Môi trường Supabase dev, locale, guest sandbox và các lựa chọn triển khai rộng hơn còn mở. OQ-005 là lịch sử quyết định, còn chỉ dẫn hiện tại quy định key do server quản lý trong Prompt 17. | `docs/project/open-questions.md`, `docs/product/decision-log.md` |
| Rejected | Decision log loại microservices từ đầu, browser gọi provider trực tiếp, code execution/auto-deploy trong MVP, gộp generate/execute/workflow thành một thao tác và ghi đè version cũ. | `DEC-R-001`–`005` |

## Stack thực tế

Phiên bản dưới đây lấy từ `pnpm-lock.yaml` và manifest đã cài. `package.json` khai báo dải semver. `pnpm-workspace.yaml` có một package và cho phép build script của esbuild.

| Tầng | Stack |
| --- | --- |
| Runtime và gói | Node.js local `22.14.0`, pnpm `12.25.1` theo `packageManager`, npm `10.9.2` có sẵn. CI chọn Node 22. AI SDK và Supabase JS yêu cầu Node 22+, một số dependency test đã khóa yêu cầu mới hơn local. |
| Web | Next.js `16.4.6` App Router, React `19.3.1`, TypeScript `5.9.3`, Tailwind `4.3.5`, shadcn/ui primitives có mã nguồn trong repo, Zod `4.6.7`. Dev dùng Turbopack, production build dùng Webpack. |
| Persistence và identity | PostgreSQL/Supabase theo schema và cấu hình, Drizzle ORM `0.45.4`, Drizzle Kit `0.31.11`, postgres.js `4.2.0`, Supabase JS `2.120.0` và SSR `0.12.7`. |
| AI | Vercel AI SDK `7.0.186`, packages OpenAI `4.0.126`, Anthropic `4.0.112` và Google `4.0.129`, bọc trong một adapter ứng dụng chung. |
| QA | ESLint `9.39.5`, Prettier `3.10.1`, Vitest `3.2.7`, Testing Library và Playwright `1.65.1`. GitHub Actions cấu hình install frozen lockfile, lint, typecheck, unit tests và build. |

## Bản đồ repository

| Đường dẫn | Trách nhiệm và điểm vào đang nối |
| --- | --- |
| `src/app/` | App Router, server-rendered pages, Route Handlers và root layout. |
| `src/components/workspace/` và `src/components/{studio,library,prompts,ui}/` | Shell responsive, toggle mode, dashboard, Studio, Library, version manager và UI primitives. Route hiện import shell/dashboard từ `components/workspace`. Có bản song song ở `components/layout` và `components/dashboard`. |
| `src/modules/identity/` | Auth guards, profile và preferences. Dashboard truy vấn trực tiếp ở `src/app/dashboard/page.tsx` dù có `dashboard-repository.ts`. |
| `src/modules/prompt-studio/` | Zod schemas, application services, repository port cho save, Drizzle repositories cho version/library, helper diff/export. |
| `src/modules/ai-execution/` | Provider port, task/provider/model catalog, factory, SDK adapter, mock và error classifier. Các use case đã nối gọi structured generation. |
| `src/infrastructure/{supabase,db}/`, `drizzle/` | Supabase browser/SSR clients, cookie refresh, Drizzle connection, schema, migrations và catalog seed. |
| `src/shared/`, `e2e/`, `.github/workflows/` | Env validation, AppError, response helpers, log redaction, smoke specs và CI. |

## Kiến trúc và luồng chạy

Kiến trúc hiện hữu là modular monolith. UI gọi Route Handler cùng origin. Handler xác thực actor, parse input và gọi application service/repository. Studio gọi `AIProviderPort`, adapter lấy SDK model từ factory server-only và trả kết quả đã chuẩn hóa. Dashboard và các trang được bảo vệ cũng đọc dữ liệu từ server. Schema Workspace bao phủ projects, requirements, clarifications, decisions, documents và context. Dashboard đọc danh sách project gần đây theo owner. Các luồng tạo dự án, roadmap và phase prompt chưa có route nghiệp vụ.

### Auth, ownership và persistence

- `src/infrastructure/supabase/server.ts` dựng SSR client từ cookie request. `src/middleware.ts` và `src/infrastructure/supabase/middleware.ts` refresh session và chuyển hướng nhóm page cần auth. `requireAuthenticatedUser` lấy actor từ `auth.getUser()` và `assertResourceOwnership` bảo vệ quyền trên tài nguyên. Auth page có email/password và Google OAuth, callback đổi code lấy session, route logout gọi sign-out. `profile-repository.ts` bootstrap thêm profile/preferences/quota.
- `getDb()` ở `src/infrastructure/db/client.ts` dùng một kết nối từ `DATABASE_URL` với `prepare: false`. Code hiện không gắn JWT/session DB cho từng request. Role và hiệu lực RLS thực tế phụ thuộc môi trường. Dashboard và Library scope list theo actor. `DrizzleLibraryRepository.getPromptWithVersions` tải prompt theo id, kiểm tra owner, rồi tải versions theo `prompt_id`.
- Có 28 bảng theo sáu file domain schema. `0000_vengeful_cloak.sql` tạo schema. `0001_rls_policies_and_triggers.sql` đặt FK đến `auth.users`, bootstrap user, bật RLS và thêm policies/immutability trigger cho các bảng được chọn. `0002_dear_shooting_star.sql` thêm `prompts.is_favorite`. Thứ tự ở `drizzle/meta/_journal.json`, seed chạy riêng. Migrations, grants, RLS cross-user và OAuth thật chưa được xác minh trong môi trường cô lập.
- `prompt_versions` unique theo prompt/version number. Restore tạo version mới và `prompts.latest_version_number` trỏ latest. `prompt_executions` có FK đến version và DB model, output, trạng thái và timestamps. `usage_records` và `usage_quotas` mới cung cấp nền dữ liệu cho execution.

### Prompt Studio và AI

1. `PromptStudioWorkspace` gửi raw input tới `POST /api/studio/analyze`, hiển thị structured analysis, missing info, variables và giả định. User sửa trường và có thể xác nhận từng giả định trên UI. `PromptStudioService` gán giả định suy ra là `Assumed` và giữ task/template metadata.
2. `POST /api/studio/generate` tạo bản tối ưu từ các trường đã chỉnh, với system instruction tách khỏi user payload và schema Zod. `POST /api/studio/save` gọi `DrizzlePromptRepository.savePromptVersion` để ghi prompt/version trong transaction. UI có copy/export draft và thao tác lưu tường minh.
3. `DrizzleLibraryRepository` cung cấp search, filter, sort/pagination, favorite/archive/tags và quản lý version. `VersionManagerView` hỗ trợ diff, tạo version và restore thành version mới. Evaluate kiểm tra owner trước khi gọi `PromptEvaluatorService`, đánh giá 7 chiều với bằng chứng, mức độ và gợi ý. `PromptLifecycleService` export Markdown/JSON theo version.
4. `AIProviderPort` có `discoverCapabilities`, `generateStructured` và `generateText`/`streamText` optional. Request chứa provider/model, instruction, nội dung, optional sampling, token budget, timeout và abort signal. `VercelAISDKAdapter` dùng `Output.object` và Zod cho structured data, hoặc chuẩn hóa text delta/finish/error nội bộ. Factory gọi `createOpenAI`, `createAnthropic` và `createGoogleGenerativeAI`. Catalog API có auth. UI Studio dùng mặc định Gemini từ task registry. Việc chọn model để execute version, chuẩn hóa usage đầy đủ và nối stream đến client nằm ở [audit Prompt 16](antigravity-to-codex-audit.md#prompt-16--kiểm-tra-theo-thành-phần).

## Routes quan sát được

| Entry point | Hành vi có code |
| --- | --- |
| `/`, `/auth`, `/auth/callback` | Landing, UI đăng nhập/đăng ký và OAuth callback. |
| `/dashboard` | Danh sách prompt/project gần đây lấy theo owner, có loading/error/empty states. |
| `/studio`, `/library`, `/prompts/[promptId]/versions` | Analyze/generate/save, Library, lịch sử/so sánh/evaluate/restore/export. |
| `/api/health`, `/api/auth/logout`, `/api/me`, `/api/me/preferences` | Liveness, logout, profile và preferences. Health kiểm tra HTTP service. |
| `/api/studio/{analyze,generate,save}`, `/api/prompts`, `/api/prompts/[promptId]` | Studio API, list/detail và cập nhật metadata. Version, restore, evaluate và export nằm dưới `[promptId]`. |
| `GET /api/ai/providers`, `GET /api/ai/models` | Catalog tĩnh có auth. Providers trả trạng thái có cấu hình. Models trả capabilities/lifecycle. |
| `/executions`, `/projects` | Mục nav disabled, chưa có app route. |

## Lệnh và biến môi trường

- Các script repo đã đối chiếu gồm `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check` và `pnpm test:e2e`. Xem [lệnh thực chạy và kết quả](antigravity-to-codex-audit.md#kiểm-tra-đã-chạy).
- Browser/config public gồm `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Server/DB gồm `NODE_ENV`, `DATABASE_URL`, `DIRECT_URL` và `SUPABASE_SERVICE_ROLE_KEY`. Drizzle CLI ưu tiên `DIRECT_URL` rồi fallback sang `DATABASE_URL`. Service role key nằm trong env schema. Auth hiện dùng SSR client/session.
- Provider server-only gồm `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` và `GOOGLE_GENERATIVE_AI_API_KEY`. Playwright đọc `CI` để điều chỉnh retries và reuse server. Nguồn tên biến là `.env.example`, `src/shared/config/env.*.ts` và config liên quan.

## Tài liệu và quy ước làm việc

- Product và nghiệp vụ ở `docs/product/{product-specification,decision-log,mvp-scope}.md` và `docs/requirements/{business-rules,user-flows,acceptance-criteria}.md`.
- Kiến trúc và data ở `docs/architecture/{system-architecture,architecture-decisions,technology-stack}.md` và `docs/database/{erd,data-dictionary,rls-policy-matrix,migration-strategy}.md`.
- Hợp đồng và UX ở `docs/ai/`, `docs/api/{endpoint-contracts.md,streaming-contract.md,openapi.yaml}`, `docs/security/`, `docs/design/` và `docs/workflows/`. Báo cáo sprint trong `docs/implementation/` phản ánh từng thời điểm. Route, import và migration là bằng chứng ở HEAD.
- Code dùng TypeScript strict, alias `@/*`, Zod v4 ở boundary, `AppError` và `jsonSuccess/jsonError` ở transport. File server-only dùng `import 'server-only'`. ESLint dùng Next Core Web Vitals và TypeScript rules. Prettier chọn single quote, trailing comma, dấu chấm phẩy và 100 cột. Khi sửa DB cần kiểm tra thứ tự migration, transaction, role thực tế và RLS bằng fixture PostgreSQL/Supabase cô lập.
- Không tìm thấy `AGENTS.md`, project instructions tương đương hoặc `PromptForge_AI_Project_Prompt_Pack.md` trong phạm vi [audit](antigravity-to-codex-audit.md#phạm-vi-và-trạng-thái-git). README, ADR, specs, sprint reports và chỉ dẫn hiện tại là nguồn đối chiếu.
