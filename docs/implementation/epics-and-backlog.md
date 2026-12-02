# Epics & Implementation Backlog — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Quy ước Estimate**: Relative Story Points (`1, 2, 3, 5, 8`) — không cam kết thời gian lịch; xem giả định capacity tại [sprint-plan.md](file:///d:/Project/BluePromt/docs/implementation/sprint-plan.md).

---

## 1. Danh mục Epics

| Epic ID | Tên Epic | Phạm vi Release | FR / BR Liên kết |
| --- | --- | --- | --- |
| `EP-01` | Foundation, Scaffold, DB, Auth & App Shell | MVP/V1.0 | `FR-UM-001`..`004`, `BR-005`, `BR-009` |
| `EP-02` | Prompt Studio Core (Input, Analyze, Clarify, Optimize, Versioning, Library, Export) | MVP/V1.0 | `FR-PS-001`..`007`, `FR-PS-009`, `BR-003`, `BR-006`, `BR-007` |
| `EP-03` | AI Platform, Multi-provider Execution, Streaming & Quota | MVP/V1.0 | `FR-PS-008`, `FR-AP-001`..`004`, `BR-004`, `BR-008`, `BR-009` |
| `EP-04` | Development Workspace: Requirements, Clarification & Decisions | MVP/V1.0 | `FR-RA-001`..`003`, `FR-SC-001`..`002`, `FR-PP-001`, `FR-PP-002`, `FR-PP-004`, `BR-001` |
| `EP-05` | Project Planner, Context & PRD Specification Generation | MVP/V1.0 | `FR-SG-001`, `FR-CM-001`, `BR-001`, `BR-006`, `BR-008` |
| `EP-06` | QA, Security Hardening, Observability & Beta Release | MVP/V1.0 | `SEC-01`..`09`, `AC-A-01`..`AC-L-02` |
| `EP-07` | Multi-phase Workflow, Context Snapshots, Tech Spec & Approvals | **V1.1** | `FR-RA-004`, `FR-PP-003`, `FR-SG-002`, `FR-WG-001`..`004`, `FR-CM-002`..`003`, `BR-002`, `BR-010` |
| `EP-08` | BYOK, Team Collaboration, File Ingestion & Sandbox Exploration | **V1.2+** | Out of MVP/V1.1 scope |

---

## 2. Implementation Backlog Chi tiết (MVP/V1.0 & V1.1)

### `EP-01`: Foundation, Scaffold, DB, Auth & App Shell (Sprint 1)

| Story ID | User Story | Priority | Pts | Dependencies | FR / BR | Acceptance Criteria & Test Scenarios | Affected Modules & Tasks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ST-101` | Là kỹ sư, tôi muốn scaffold Next.js 16 + React 19 + TS strict + Tailwind v4 + shadcn/ui + Vitest + Playwright + CI checks để có nền tảng code sạch. | Must | 5 | `OQ-001`, `OQ-002` | — | **AC**: `lint`, `typecheck`, `vitest`, `build` chạy pass.<br>**Test**: Smoke test Vitest & Playwright. | **FE/DevOps/QA**: `package.json`, `tsconfig.json`, `globals.css`, `.github/workflows/ci.yml`. |
| `ST-102` | Là kỹ sư, tôi muốn thiết lập Drizzle ORM + `postgres.js` (`prepare: false`) + migrations + RLS base cho schema MVP để lưu trữ dữ liệu an toàn. | Must | 8 | `ST-101`, `OQ-003` | `BR-003`, `BR-005` | **AC**: Migration chạy sạch trên dev DB; RLS chặn cross-user.<br>**Test**: `SEC-02`, `SEC-09` (immutability trigger). | **DB/BE/Sec**: `drizzle/`, `src/infrastructure/db/`, `env.server.ts`. |
| `ST-103` | Là người dùng, tôi muốn đăng ký, đăng nhập, đăng xuất và duy trì session an toàn để bảo vệ tài nguyên cá nhân. | Must | 5 | `ST-102` | `FR-UM-001`, `FR-UM-004`, `BR-005` | **AC**: `AC-A-01`, `AC-A-03`, `AC-A-04`.<br>**Test**: `SEC-01`, Playwright auth flow. | **BE/FE/Sec**: `@supabase/ssr`, `middleware.ts`, `/auth`, `/api/auth/logout`. |
| `ST-104` | Là người dùng, tôi muốn hoàn tất onboarding chọn Guided/Advanced mode và xem Responsive App Shell + Dashboard. | Must | 5 | `ST-103` | `FR-UM-002`, `FR-UM-003` | **AC**: `AC-A-02`; responsive Desktop/Tablet/Mobile.<br>**Test**: Playwright viewport & keyboard nav test. | **FE/BE**: `identity`, `/onboarding`, `/dashboard`, `/settings`, `AppShell`. |

### `EP-02`: Prompt Studio Core (Sprint 2)

| Story ID | User Story | Priority | Pts | Dependencies | FR / BR | Acceptance Criteria & Test Scenarios | Affected Modules & Tasks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ST-201` | Là người dùng, tôi muốn tạo prompt từ nhu cầu tự nhiên hoặc nhập tay và tự động trích xuất biến `{{}}`. | Must | 5 | `ST-104` | `FR-PS-001`, `FR-PS-005`, `BR-006` | **AC**: `AC-B-01`, `AC-B-02`, `AC-B-03`.<br>**Test**: Unit test variable regex parser + Zod validation. | **Domain/BE/FE**: `prompt-studio`, `/studio`, `/api/prompts`. |
| `ST-202` | Là người dùng, tôi muốn phân tích prompt để thấy `missing_information`, `ambiguities` và trả lời clarification mà không tự ý sửa prompt gốc. | Must | 5 | `ST-201`, `ST-301` | `FR-PS-002`, `FR-SC-001`, `BR-007`, `BR-008` | **AC**: `AC-C-01`, `AC-C-02`.<br>**Test**: `SEC-05`, `SEC-06` (mock malformed JSON). | **AI/BE/FE**: `prompt-studio`, `/api/prompts/:id/analyze`. |
| `ST-203` | Là người dùng, tôi muốn tối ưu (Generate Prompt), chấm điểm (Evaluate), so sánh diff và Restore version mà không làm mất lịch sử cũ. | Must | 8 | `ST-202` | `FR-PS-003`, `FR-PS-004`, `FR-PS-006`, `BR-003` | **AC**: `AC-E-01`..`AC-E-04`.<br>**Test**: Unit test immutability & version increment. | **Domain/BE/FE**: `/api/prompts/:id/optimize|evaluate|versions|restore`, `SCR-06`. |
| `ST-204` | Là người dùng, tôi muốn tìm kiếm, lọc theo tag/`task_type`, archive và export `.md`/`.json` trong Prompt Library. | Must | 5 | `ST-201` | `FR-PS-007`, `FR-PS-009`, `BR-005` | **AC**: `AC-G-01`..`AC-G-03`.<br>**Test**: Cross-user isolation & export secret check. | **BE/FE**: `/library`, `/api/prompts`, `/archive`, `/export`. |

### `EP-03`: AI Platform, Multi-provider Execution, Streaming & Quota (Sprint 3)

| Story ID | User Story | Priority | Pts | Dependencies | FR / BR | Acceptance Criteria & Test Scenarios | Affected Modules & Tasks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ST-301` | Là hệ thống, tôi cần `AIProviderPort`, `VercelAISDKAdapter` (OpenAI, Anthropic, Gemini), Model Registry & Capability Matrix chạy 100% ở server. | Must | 8 | `ST-102` | `FR-AP-001`, `FR-AP-002`, `FR-AP-004`, `BR-006`, `BR-009` | **AC**: `AC-L-02`, `SEC-03`, `SEC-04`.<br>**Test**: Adapter normalization & redaction unit tests. | **AI/Infra/Sec**: `ai-execution`, `/api/ai/providers|models|recommend`. |
| `ST-302` | Là người dùng, tôi muốn thực thi prompt (`Execute Prompt`) với SSE streaming, Cancel lưu partial output và Retry an toàn. | Must | 8 | `ST-201`, `ST-301` | `FR-PS-008`, `BR-004`, `BR-008` | **AC**: `AC-F-01`..`AC-F-04`.<br>**Test**: SSE stream/cancel integration test + Playwright E2E. | **AI/BE/FE**: `/api/prompts/:id/execute`, `/api/executions/:id/cancel`, `StreamingOutputViewer`. |
| `ST-303` | Là người dùng & vận hành, tôi muốn kiểm tra lịch sử `prompt_executions`, usage tokens và áp dụng `QuotaGuard` chống lạm dụng. | Must | 5 | `ST-301`, `ST-302` | `FR-AP-003`, `BR-005` | **AC**: `AC-L-01`, `SEC-08`.<br>**Test**: Quota limit `429` & `Idempotency-Key` deduplication tests. | **BE/DB/FE**: `usage_quotas`, `usage_records`, `/executions`, `/settings/usage`. |

### `EP-04`: Development Workspace Core (Sprint 4)

| Story ID | User Story | Priority | Pts | Dependencies | FR / BR | Acceptance Criteria & Test Scenarios | Affected Modules & Tasks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ST-401` | Là người dùng, tôi muốn tạo Project, cập nhật Brief và quản lý `project_requirements` (bao gồm trích xuất bằng AI). | Must | 8 | `ST-104`, `ST-301` | `FR-PP-001`, `FR-PP-002`, `FR-RA-001`, `BR-005` | **AC**: `AC-H-01`, `AC-H-02`, `AC-H-03`.<br>**Test**: Cross-project isolation & Zod extraction tests. | **Workspace/BE/FE**: `/projects`, `/projects/:id`, `/requirements`. |
| `ST-402` | Là người dùng, tôi muốn chạy phân tích mơ hồ/thiếu sót trên Brief, trả lời clarification và ghi nhận `Confirmed`/`Assumed`/`Rejected` vào Decision Log. | Must | 8 | `ST-401` | `FR-RA-002`, `FR-RA-003`, `FR-SC-001`, `FR-SC-002`, `FR-PP-004`, `BR-001` | **AC**: `AC-D-01`, `AC-D-02`.<br>**Test**: Unit test `BR-001` (không tự nâng `Assumed` -> `Confirmed`) + `decision_history` append-only. | **Workspace/AI/DB/FE**: `/clarifications`, `/decisions`, `SCR-12`, `SCR-14`. |

### `EP-05`: Project Context & Specification Generation (Sprint 5)

| Story ID | User Story | Priority | Pts | Dependencies | FR / BR | Acceptance Criteria & Test Scenarios | Affected Modules & Tasks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ST-501` | Là người dùng, tôi muốn quản lý `ProjectContext` (`context_items`) và tự động gắn cờ `context_stale` khi Decision/Brief thay đổi. | Must | 5 | `ST-402` | `FR-CM-001`, `BR-010` | **AC**: Thay đổi decision đánh dấu stale trên PRD chưa khóa.<br>**Test**: Integration test stale flagging. | **Context/BE/DB**: `context_items`, `StaleContextBanner`. |
| `ST-502` | Là người dùng, tôi muốn sinh bản nháp PRD từ `ProjectContext` (phân tách rõ `Confirmed` vs `Assumed`/`Pending`), chỉnh sửa an toàn và export Markdown. | Should | 8 | `ST-501`, `ST-301` | `FR-SG-001`, `BR-001`, `BR-008` | **AC**: `AC-I-01`, `SEC-07` (XSS Markdown sanitization).<br>**Test**: Playwright PRD generation & safe render test. | **Workspace/AI/FE**: `/api/projects/:id/specs/generate`, `SCR-13`. |

### `EP-06`: MVP Polish, QA, Security Hardening & Beta Release (Sprint 6–7)

| Story ID | User Story | Priority | Pts | Dependencies | FR / BR | Acceptance Criteria & Test Scenarios | Affected Modules & Tasks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ST-601` | Là người dùng, tôi muốn xem/lọc chi tiết lịch sử thực thi & điều hướng mượt trên Mobile (Tabs/Drawers) và đạt chuẩn Accessibility. | Must | 5 | `ST-204`, `ST-303`, `ST-502` | `FR-PS-008`, Responsive & A11y | **AC**: Mobile viewport không tràn ngang; keyboard-only pass các luồng chính.<br>**Test**: Playwright mobile (`375x812`) & keyboard tests. | **FE/QA**: `SCR-05`, `SCR-09`, `SCR-12`, `SCR-13`. |
| `ST-701` | Là QA/Security Lead, tôi muốn chạy toàn bộ suite `SEC-01`..`SEC-09`, kiểm tra secret bundle, CSP headers và cấu hình logging/monitoring cho Beta. | Must | 8 | `ST-601` | `BR-001`..`BR-010` | **AC**: 0 lỗi P0/P1; 100% `SEC-*` pass; CI green.<br>**Test**: Full Vitest + Playwright + Bundle secret scan. | **QA/Sec/DevOps**: `security-test-plan.md`, Vercel/Supabase prod env check. |

### `EP-07`: V1.1 — Multi-Phase Workflow, Context Snapshots, Tech Spec & Approvals *(Ngoài MVP V1.0)*

| Story ID | User Story | Priority | Pts | Dependencies | Release | FR / BR |
| --- | --- | --- | --- | --- | --- | --- |
| `ST-801` | Conflict Detection (`FR-RA-004`), Document Versioning (`FR-PP-003`) & Technical Spec Generation (`FR-SG-002`). | Should | 8 | `EP-05` | **V1.1** | `AC-I-02` |
| `ST-802` | Immutable `ContextSnapshot` (`FR-CM-002`) & Token Budget Assembly (`FR-CM-003`). | Must | 5 | `ST-501` | **V1.1** | `AC-K-01`, `AC-K-02`, `BR-010` |
| `ST-803` | Roadmap DAG Generator (`FR-WG-001`, `FR-WG-002`), Phase Prompt (`FR-WG-003`), Human Approval Gate (`FR-WG-004`) & Inngest durable steps (nếu cần). | Must | 13 | `ST-801`, `ST-802` | **V1.1** | `AC-J-01`..`AC-J-03`, `BR-002` |
