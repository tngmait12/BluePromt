# PromptForge — Current Project State

## Checkpoint mới nhất — Prompt 21 (2026-12-03, Asia/Saigon)

Phần này là trạng thái working tree mới nhất; checkpoint Prompt 19 bên dưới được giữ làm lịch sử. HEAD vẫn là `f7fe20c`; không tạo commit mới. Các thay đổi Prompt 20 có sẵn trước phiên làm việc này được giữ lại.

- **Đã triển khai Prompt 21 — Workflow Generator** trong module `context-workflow`: template version/scope/applicability; mười phase phần mềm mặc định; custom template project-scoped bất biến; phase/dependency services, graph validation, required-input gate và tám trạng thái theo prompt.
- **Last Completed Prompt:** Prompt 21 — Development Roadmap, Phase Graph & Workflow Templates. **Acceptance criteria bắt buộc: PASS** theo test và kiểm tra bên dưới. Current Sprint: Sprint 6 — Workflow Generator & Context Manager. Next Prompt: Prompt 22 — Phase Prompt Generator, Context Snapshot & Approval Workflow. Chưa bắt đầu.
- Tab **Roadmap** tại `/projects/{projectId}/roadmap` có board, nhóm song song, lý do dependency bắt buộc, blockers, input links, deliverables, acceptance criteria, status note, chỉnh template/graph và event history. Project archived chỉ đọc.
- API thực tế: GET/POST/PATCH `/api/projects/{projectId}/roadmap`, GET/POST `.../workflow-templates`, PATCH `.../phases/{phaseId}`, GET `.../phases/{phaseId}/prompt-readiness`. Mọi mutation kiểm tra owner/archive, dùng project lock; phase/graph updates có `expectedRevision`.
- Migration mới `0008_workflow_generator` sau các migration `0006`–`0007` có sẵn của Prompt 20. Thêm `workflow_templates`, `project_workflows`, `project_phases`, `phase_dependencies`, `workflow_events`; seed template v1; composite FK, DAG trigger, RLS và immutable history/template triggers. Chuỗi migration đã chạy trong PostgreSQL loopback cô lập, **chưa áp dụng Supabase/môi trường đích**.
- Tái sử dụng context từ Workspace và digest từ Specification Generator để required document phải có approved head còn khớp nguồn hiện tại. `Skipped` không thỏa prerequisite Approved. Phase prompt chưa được sinh; Prompt 21 cung cấp guard và endpoint preflight cho Prompt 22.

Kiểm chứng source mới nhất:

| Kiểm tra                                                | Kết quả                                                                                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                             | PASS, không warning                                                                                                                         |
| `pnpm typecheck` và TypeScript trong production build   | PASS                                                                                                                                        |
| `pnpm test` với ba database PostgreSQL cô lập           | **114/114 tests, 30 files PASS**, gồm 25 integration tests và 89 unit/component tests; không skip                                           |
| Test mới riêng Prompt 21                                | **28 tests PASS**: 17 domain, 4 component, 7 HTTP/PostgreSQL integration                                                                    |
| `pnpm build`                                            | PASS; các route roadmap/template/phase xuất hiện trong output; còn warning middleware convention có sẵn                                     |
| `pnpm test:e2e`                                         | 3/3 Chromium smoke PASS (landing/health/responsive, auth controls, unauthenticated prompt API); chưa phải authenticated roadmap browser E2E |
| `pnpm exec drizzle-kit generate --name workflow_verify` | No schema changes, nothing to migrate                                                                                                       |

Đọc [báo cáo triển khai Sprint 6](../implementation/sprint-6-workflow-generator.md) để xem graph, bảng chuyển trạng thái, DB/API contract và giới hạn. Prompt tiếp theo là **Prompt 22 — Phase Prompt Generator, Context Snapshot & Approval Workflow**: phải tái kiểm tra gate khi tạo snapshot/dispatch, không dùng kết quả preflight như quyền vượt prerequisite. Chưa triển khai phase output versions/snapshots, downstream impact hoặc durable execution; không suy ra các năng lực đó từ lịch sử thao tác hiện tại.

---

## Checkpoint lịch sử — Prompt 19

Checkpoint: 2026-12-03 (Asia/Saigon). Trạng thái được đối chiếu với source tại `main`, HEAD `f7fe20c` (`Project Planner Foundation trong mục Projects của PromptForge`) và các kiểm tra chạy trong lần bàn giao này.

| Mục                                     | Trạng thái                                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Last Completed Prompt tại checkpoint cũ | **Prompt 19 — Project Workspace & Project Context Foundation**, commit `f7fe20c`. Acceptance criteria tại checkpoint đó: **PASS**. |
| Current Sprint tại checkpoint cũ        | **Sprint 5 — Project Planner**.                                                                                                    |
| Next Prompt tại checkpoint cũ           | **Prompt 20 — Generate PRD, Technical Specification & Project Documents** theo `D:/Project/PromptAI.md`.                           |

## Completed Features

- Projects: tạo, liệt kê, xem, cập nhật và lưu trữ. Danh sách có bộ lọc active/archived. Project đã archive ở chế độ chỉ đọc.
- Project brief: tên, mô tả, tầm nhìn, nhóm người dùng mục tiêu, nền tảng, ràng buộc, mục tiêu và nội dung brief dán thủ công. Các trường cấu trúc và nội dung dán được ghép cho Requirement Analyzer trong giới hạn 12.000 ký tự.
- Project requirements: thêm, sửa, xem lịch sử; hỗ trợ feature/functional, non-functional, business rule, acceptance criteria và các nhóm phân tích trước đó. Trạng thái là `pending`, `assumed`, `confirmed`, `rejected`. Xác nhận yêu cầu cần hành động tường minh của owner.
- Project decisions: thêm, sửa, lọc theo trạng thái và xem lịch sử trước/sau. Thay đổi quyết định được ghi append-only cùng actor và thời gian. Quyết định từ clarification tiếp tục dùng flow tương ứng.
- Project overview, navigation, empty states và trang tài liệu chỉ đọc với trạng thái context stale. Context API tổng hợp dữ liệu theo project.
- Phân quyền giới hạn theo owner và project. Ràng buộc DB ngăn requirement nối sang decision thuộc project khác. Brief và context được xem là dữ liệu đầu vào không đáng tin cậy cho AI.

## Implementation Details

- Kiến trúc hiện tại vẫn là Next.js App Router modular monolith, dùng Supabase Auth, Drizzle/PostgreSQL, Zod và các service/repository theo module. Không thêm dependency.
- Domain và application chính ở `src/modules/workspace/domain/project-planner.ts`, `workspace-model.ts`, `workspace-contract.ts`, `workspace-repository.ts` và `src/modules/workspace/application/workspace-service.ts`. `DrizzleWorkspaceRepository` thực hiện truy vấn project-scoped, transaction, khóa project và ghi lịch sử.
- API dùng `/api/projects` cùng các route con cho requirements, decisions, context và documents. UI tái sử dụng App Shell và component hiện có.
- Brief revision được tăng khi nội dung brief thay đổi. Cập nhật có timestamp kiểm tra ghi đè. Thay đổi project data đánh dấu tài liệu chưa approved trong cùng project là stale.
- Tài liệu đang được đọc từ version mới nhất đã lưu. Tạo/sinh tài liệu, versioning và ingestion file nâng cao thuộc Prompt 20 hoặc phase tiếp theo.

## Modified Files

Checkpoint `f7fe20c` thay đổi 38 file. Các nhóm chính:

- Database: `drizzle/0005_project_planner.sql`, `drizzle/meta/0005_snapshot.json`, `drizzle/meta/_journal.json`, `src/infrastructure/db/schema/workspace.ts`.
- Domain/application: `src/modules/workspace/domain/project-planner.ts`, `workspace-contract.ts`, `workspace-model.ts`, `workspace-repository.ts`, `src/modules/workspace/application/workspace-service.ts`, `src/modules/workspace/infrastructure/drizzle-workspace-repository.ts`.
- API: project, requirement, decision, context và document routes dưới `src/app/api/projects/`.
- UI: dashboard và các trang `/projects`, project overview, requirements, decisions và documents; component forms/editors/history/archive dưới `src/components/projects/`.
- Tests: `src/modules/workspace/infrastructure/workspace.integration.test.ts`, `src/components/projects/requirements-workspace.test.tsx`.
- Contracts/docs: `docs/api/endpoint-contracts.md`, `docs/api/openapi.yaml`, `docs/database/rls-policy-matrix.md`, `docs/implementation/sprint-5-project-workspace.md`.
- Lần bàn giao này cập nhật thêm riêng `docs/handover/current-project-state.md`.

## Database Changes

- Migration mới duy nhất là `0005_project_planner`. Migration thêm `brief_details` và `archived_at`, chuẩn hóa trạng thái requirements, thêm FK ghép `(project_id, decision_id)`, tạo `project_requirement_history` append-only và bổ sung metadata cho decision history.
- Dữ liệu brief cũ được giữ. Trạng thái requirement cũ được ánh xạ sang các trạng thái hỗ trợ; project archive cũ nhận `archived_at` từ thời điểm cập nhật trước đó.
- RLS/read scope và quyền ghi server-side được cập nhật cho dữ liệu context, tài liệu và history.

## Migration Status

- `0005_project_planner` đã chạy trong PostgreSQL loopback test databases cho integration tests. Migration chain hiện tại tạo được schema mới.
- Drizzle generate trên schema và journal hiện tại trả về **No schema changes, nothing to migrate**. Không phát sinh migration trùng.
- Migration **chưa được áp dụng lên Supabase hoặc môi trường đích**. Cần xác định đích và thực hiện kiểm chứng triển khai trước khi rollout.

## Test Results

Các kiểm tra dưới đây được chạy lại trong lần bàn giao này, trên source của HEAD hiện tại:

| Kiểm tra                                                                                 | Kết quả                                                                                 |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Lint — `pnpm lint`                                                                       | PASS                                                                                    |
| Typecheck — `pnpm typecheck`                                                             | PASS                                                                                    |
| Unit/component — Vitest, loại integration                                                | PASS, 58 tests / 23 files                                                               |
| Integration — workspace và execution trên PostgreSQL loopback cô lập                     | PASS, 17 tests / 2 files; migration chạy trong test setup                               |
| Tổng Vitest                                                                              | PASS, 75 tests                                                                          |
| Production build — Next.js 16 webpack trên snapshot sạch, không chép `.env`/`.env.local` | PASS. Có cảnh báo convention `middleware` đã deprecated.                                |
| Browser E2E — Chrome, suite repo hiện có                                                 | PASS, 3/3 smoke: landing/health/responsive, auth controls và unauthenticated prompt API |
| Schema/migration diff — Drizzle generate                                                 | PASS, không có thay đổi schema                                                          |
| Git whitespace — `git diff --check HEAD~1 HEAD`                                          | PASS                                                                                    |

Browser suite hiện có chưa chạy project CRUD với session đã xác thực. Sprint 5 implementation report ghi nhận riêng một Chrome mobile smoke với Supabase auth mô phỏng và PostgreSQL test cho luồng tạo project, brief, xác nhận requirement, decision history, empty documents và archive. Không có kiểm chứng provider AI live hoặc Supabase đích trong lần này.

## Known Issues

- Next.js cảnh báo quy ước file `middleware` đã deprecated; chưa chặn build.
- Tài liệu của project mới hỗ trợ xem version đã lưu. Sinh tài liệu và quản lý version chưa nằm trong Sprint 5.
- Browser E2E tự động hiện tại chưa bao phủ workspace có phiên đăng nhập. Kiểm chứng project flow trong Sprint 5 là smoke thủ công/mô phỏng được mô tả trong implementation report.
- Migration `0005` chưa được chạy trên Supabase đích. Chưa có bằng chứng tương thích môi trường triển khai.
- Một số dependency dev báo yêu cầu Node `^22.22.2 || ^24.15.0 || >=26.0.0`; môi trường kiểm tra hiện là Node 22.14.0. Lint, test, build đều chạy thành công nhưng nên đồng bộ Node runtime với yêu cầu dependency.

## Pending Tasks

1. Thực hiện Prompt 20 về PRD, technical specification và project documents, sử dụng Project Planner và context API hiện có.
2. Trước khi triển khai migration, xác định Supabase/môi trường đích, kiểm tra backup và chạy migration theo quy trình release của project.
3. Bổ sung authenticated browser E2E cho project workspace khi có cơ chế session test ổn định.
4. Lên kế hoạch thay `middleware` convention theo hướng dẫn Next.js và đồng bộ Node runtime với engine yêu cầu của dependency.

## Dependencies

- Prompt 19 dùng các dependency đã có: Prompt 18 Requirement Analyzer/Clarification Engine, Supabase Auth, Drizzle/PostgreSQL và App Shell. Không có dependency package mới.
- Prompt 20 có thể dùng Project/Requirement/Decision/Context API hiện tại. Sinh/phiên bản tài liệu và AI provider phải tuân theo các module/contracts hiện có.
- Mọi xác minh production tiếp tục cần cấu hình môi trường đích. Không dùng credentials live trong kiểm tra cục bộ.

## Git Checkpoint

- `main` và `origin/main` đang ở `f7fe20c` tại thời điểm bắt đầu bàn giao. Commit Prompt 19 có 38 file, không thấy file ngoài phạm vi trong danh sách commit.
- `.env` và `.env.local` bị ignore. Quét các file trong commit theo mẫu token phổ biến và database URL có credential không phát hiện candidate. Không đọc hoặc in giá trị secret.
- Không tạo commit trong quy trình bàn giao. Sau cập nhật này, dự kiến chỉ `docs/handover/current-project-state.md` là thay đổi chưa commit.
- Commit message tham khảo cho checkpoint Prompt 19 đã tồn tại: `feat(projects): add project planner workspace foundation`. Không tạo commit mới nếu chưa được yêu cầu.
