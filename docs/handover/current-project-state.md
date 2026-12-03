# PromptForge — Current Project State

## Checkpoint mới nhất — Prompt 23 (2026-12-03, Asia/Saigon)

- **Sprint 6 — Durable Workflow Execution & Artifact Management** đã triển khai trên `main` từ baseline `5474388` (Prompt 22). Code Prompt 19–22 đã có trong repository. Bản bàn giao cũ ghi mốc trước khi commit Prompt 22.
- Roadmap phase có workflow nền từ phase prompt đã đóng băng, dùng AI execution/quota hiện hữu, tạo bản nháp Markdown và đợi chủ project gửi duyệt. Run lưu trạng thái, checkpoint từng step, lease, retry có giới hạn, timeout, cancel và resume. Approval của output ghi cùng transaction với checkpoint. Phase sau dùng các prerequisite Approved của DAG.
- Inngest SDK 4.27.0 đánh thức worker mỗi phút qua `/api/inngest` khi bật cờ V1.1. PostgreSQL là nguồn trạng thái. Migration `0010_durable_workflows` bổ sung run, step, trace và ràng buộc artifact. Lịch sử phase giữ nguyên các output version cũ và bổ sung metadata artifact.
- Endpoint owner-scoped `GET/POST /api/projects/{projectId}/phases/{phaseId}/runs` dùng envelope Workspace. Các lệnh start, cancel và resume có từ Phase Workspace. Artifact đã duyệt là version bất biến. Bản nháp trỏ đến Execution Detail.
- Migration chain được kiểm tra trên PostgreSQL loopback cô lập. Việc áp dụng migration lên Supabase đích, sync Inngest Cloud và kiểm chứng browser với Supabase thật thuộc bước release đích. Workflow mặc định tắt cho đến khi cấu hình scheduler. Bước kế tiếp trong prompt pack là Prompt 24 — Full Test Strategy, Evaluation Dataset & Regression Suite.

| Kiểm tra | Kết quả |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | PASS. Build còn cảnh báo convention middleware từ baseline. |
| `pnpm test` | 130/130 PASS trên 33 files, gồm 34 test tích hợp PostgreSQL. Bộ kiểm tra SDK route và Phase Workspace được chạy lại sau thay đổi yêu cầu chữ ký sync, 5/5 PASS. |
| `pnpm test:e2e` | 3/3 Chromium smoke PASS. Luồng phase authenticated được bao phủ qua HTTP/PostgreSQL và component tests. |
| `pnpm exec drizzle-kit generate --name durable_workflow_verify` | Schema và snapshot khớp. Drizzle không phát sinh migration mới. |
| `pnpm install --frozen-lockfile --lockfile-only --ignore-scripts`, `git diff --check` | PASS. |

SDK introspection và kiểm tra chữ ký tại route đã qua. Phiên này chưa xác minh cron đầu cuối với Dev Server riêng hoặc provider thật. Công cụ chặn thao tác khởi động app với cấu hình Inngest Dev.

Xem [báo cáo Prompt 23](../implementation/sprint-6-durable-workflows.md) và [hợp đồng API](../api/endpoint-contracts.md#triển-khai-prompt-23-2026-12-03).

## Checkpoint lịch sử — Prompt 22 (2026-12-03, Asia/Saigon)

### Last Completed Prompt

**Prompt 22 — Phase Prompt Generator, Context Snapshot & Approval Workflow. Acceptance Criteria: PASS**, theo unit, PostgreSQL integration và component tests bên dưới. Current Sprint: Sprint 6 — Workflow Generator & Context Manager. Next Prompt: **Prompt 23 — Durable Workflow Execution & Artifact Management**, chưa bắt đầu. Working tree trên `main`, baseline commit `fe451dd`. Chưa tạo commit mới.

### Completed Features

- Chi tiết phase trong Roadmap cho phép chọn requirements/decisions, cấu hình context budget, tạo prompt theo template 14 mục, mở prompt trong Prompt Studio dưới dạng bản nháp riêng, thực thi prompt đã lưu, gửi output và approve, request revision hoặc reject.
- Snapshot chứa context được chọn với nguồn, version và digest. Các đầu vào chỉ được nạp khi phase khai báo. Tài liệu bắt buộc phải là approved head còn khớp digest. Assumptions và pending decisions được thể hiện riêng.
- Output, approval, prompt và snapshot có version bất biến. Execution detail truy xuất snapshot. Context change đánh dấu phase liên quan và transitive dependents cần review; server chặn execute và approve khi nguồn đã thay đổi.

### Implementation Details

- Tiếp tục modular monolith hiện hữu. Module `context-workflow` tái sử dụng `WorkflowService`, `WorkflowRepository`, `DrizzleWorkspaceRepository`, input gate Prompt 21, `AIProviderPort`, execution quota, Prompt Studio và `buildIsolatedUserPayload`. Không thêm package.
- Prompt template cố định v1.0.0 có 14 mục, dữ liệu không tin cậy được escape trong payload, system instruction giữ riêng. Budget mặc định 24,000, giới hạn 1,024–64,000. Ước lượng theo byte UTF-8 cùng phần dự phòng của execution. Không đạt budget trả 422.
- API phase `GET`, `POST .../prompt`, `POST .../outputs`, `POST .../approve`, `POST .../reopen`. Các lệnh ghi khóa project và dùng `expectedRevision`. `approve` nhận `approved`, `changes_requested`, `rejected`.
- Component `PhaseWorkspace` dùng Roadmap, hiển thị snapshot, output, execution và review history. Prompt phase trong Version Manager là chỉ đọc. Studio mở prompt nguồn thành bản nháp mới. Phase Prompt output không thể ghi đè qua giao diện Prompt Studio.
- Impact analysis tính từ snapshot prompt gần nhất và lan truyền theo dependency DAG. Giữ tương thích với output Approved cũ của Prompt 21 qua legacy digest. Migration thêm composite FK theo project/phase, RLS owner-read, trigger provenance và immutability cho artifact records.

### Modified Files

- Database: `drizzle/0009_phase_context_and_approval.sql`, `drizzle/meta/0009_snapshot.json`, `drizzle/meta/_journal.json`, `src/infrastructure/db/schema/phase-context.ts`, `schema/index.ts`.
- Context/workflow: `src/modules/context-workflow/domain/phase-context-contract.ts`, `phase-prompt-template.ts`, `workflow-contract.ts`, `workflow-repository.ts`, `workflow-rules.ts`, `src/modules/context-workflow/application/phase-context.ts`, `phase-artifact-service.ts`, `workflow-service.ts`, `src/modules/context-workflow/infrastructure/drizzle-phase-artifacts.ts`, `drizzle-workflow-repository.ts`.
- UI/routes: `src/app/api/projects/[projectId]/phases/[phaseId]/route.ts`, `prompt/route.ts`, `outputs/route.ts`, `approve/route.ts`, `reopen/route.ts`, `src/app/projects/[projectId]/roadmap/[phaseId]/page.tsx`, `src/components/projects/phase-workspace.tsx`, `roadmap-workspace.tsx`, `src/app/studio/page.tsx`, `src/components/studio/prompt-studio-workspace.tsx`, `src/components/prompts/version-manager-view.tsx`, `src/components/executions/execution-detail-view.tsx`.
- Execution/prompt/workspace: `src/modules/ai-execution/application/execution-service.ts`, `execution-errors.ts`, `domain/execution-store.ts`, `execution-contract.ts`, `infrastructure/drizzle-execution-repository.ts`, `src/modules/prompt-studio/infrastructure/drizzle-library-repository.ts`, `drizzle-prompt-repository.ts`, `src/modules/workspace/infrastructure/drizzle-workspace-repository.ts`.
- Tests/docs: `src/modules/context-workflow/application/phase-context.test.ts`, `src/modules/context-workflow/infrastructure/workflow.integration.test.ts`, `src/components/projects/phase-workspace.test.tsx`, `docs/api/endpoint-contracts.md`, `docs/api/openapi.yaml`, `docs/implementation/sprint-6-context-and-approval.md`, handover này.

### Database Changes and Migration Status

Migration `0009_phase_context_and_approval` thêm `context_snapshots`, `phase_prompts`, `phase_output_versions`, `phase_approvals`, composite foreign keys, provenance/immutable triggers và owner RLS. Migration chain được thực thi trong PostgreSQL loopback 18.6 cô lập cho ba integration suites. `drizzle-kit generate --name phase_context_verify` trả `No schema changes, nothing to migrate`. Chưa áp dụng migration lên Supabase hoặc môi trường đích.

### Test Results

| Kiểm tra                                                     | Kết quả                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `pnpm lint`                                                  | PASS                                                                           |
| `pnpm typecheck`                                             | PASS                                                                           |
| `pnpm test`                                                  | PASS, 120/120 test, 32 files. 27 PostgreSQL integration test trên ba DB cô lập |
| `pnpm test:e2e`                                              | PASS, 3/3 Chromium smoke. Chưa phải authenticated phase browser flow           |
| `pnpm build`                                                 | PASS, các route phase prompt mới được đóng gói                                 |
| `pnpm exec drizzle-kit generate --name phase_context_verify` | PASS, không phát sinh migration mới                                            |
| `git diff --check`                                           | PASS                                                                           |

### Known Issues and Technical Debt

- Build có cảnh báo convention `middleware` deprecated đã tồn tại từ baseline.
- Authenticated phase journey chưa được bao phủ bởi Playwright. UI được kiểm thử bằng component test và các HTTP flow bằng PostgreSQL integration.
- Token budget dùng ước lượng byte UTF-8 cộng safety allowance, không dùng tokenizer riêng theo model. Execution tiếp tục kiểm tra giới hạn model trước dispatch.
- Không kiểm chứng live provider hay Supabase đích. Môi trường đích cần nhận migration `0009` trước khi dùng tính năng.
- Prompt Studio draft từ phase lưu như prompt độc lập, không giữ quan hệ nguồn với phase. Output gửi duyệt vẫn phải tham chiếu phase prompt đã đóng băng.

### Pending Tasks and Dependencies

- Prompt 23 có thể dùng output versions, execution provenance, `phaseContext`, snapshot và approval hiện có. Durable workflow, retry/resume và workflow run persistence chưa thuộc Prompt 22.
- Apply migration lên môi trường đích theo quy trình deploy của repository, rồi kiểm chứng authenticated workflow ở môi trường đó.
- Dependency Prompt 19–21 đã có trong source và được kiểm tra qua ba migration-backed integration suites.

### Git Checkpoint

- Branch `main`, baseline HEAD `fe451dd` (`Development Roadmap, Phase Graph & Workflow Templates`), chưa commit Prompt 22. Working tree có 42 path thay đổi hoặc mới, thuộc các file nhóm kể trên. `git diff --check` sạch.
- `.gitignore` loại `.env`, `.env*.local`; rà soát tên/chuỗi nhạy cảm trong phạm vi source thay đổi không tìm thấy credentials. Kết quả `draft-secret` trong unit test là fixture cố ý kiểm tra lọc dữ liệu.
- Không thấy migration/schema trùng; journal và snapshot `0009` đi cùng migration SQL. Không phát hiện thay đổi ngoài phạm vi Prompt 22 trong diff đã kiểm tra.
- Commit message đề xuất: `feat(workflow): add phase prompts, context snapshots, and approvals`. Chưa tạo commit.

Đọc [báo cáo triển khai Prompt 22](../implementation/sprint-6-context-and-approval.md). Next Prompt là **Prompt 23 — Durable Workflow Execution & Artifact Management**, chưa bắt đầu.

## Checkpoint lịch sử — Prompt 21 (2026-12-03, Asia/Saigon)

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
