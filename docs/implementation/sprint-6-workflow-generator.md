# Sprint 6 — Workflow Generator

Ngày triển khai: 2026-12-03 (Asia/Saigon). Phạm vi: Prompt 21 trong `D:/Project/PromptAI.md`.

## Context và dependency đã xác minh

- Không tìm thấy `AGENTS.md` hoặc project instruction file bổ sung trong repository/thư mục cha. Đã đọc README, handover, Product Specification, Functional Specification, Business Rules, acceptance criteria, ADR, database design và workflow/screen specifications.
- Handover cũ dừng ở Prompt 19 (`f7fe20c`), trong khi working tree đã có Prompt 20 chưa commit: Specification Generator, tám template versioned, document history/review và migrations `0006`–`0007`. Giữ nguyên các thay đổi có sẵn, tái sử dụng `ownedProject`, `readProjectContext`, `requireActive`, context digest, HTTP envelope và project navigation.
- Source xác nhận có Project CRUD, requirements/decisions, clarification readiness, Supabase auth và PostgreSQL/Drizzle. Không có module Workflow hoặc phase tables trước lần triển khai này.
- Prompt 22 (phase prompt generation, immutable snapshots, approval/revision artifacts và downstream impact) và Prompt 23 (durable execution) là bước tiếp theo. Prompt 21 cung cấp gate dùng lại được; không tạo phase prompt hay execution trước các bước đó.

## Thiết kế và hành vi

Module `src/modules/context-workflow/{domain,application,infrastructure}` giữ kiến trúc modular monolith theo ADR-0001 và system architecture. Không thêm package, AI provider hay background engine. Roadmap là đề xuất xác định từ template đã kiểm tra, không gọi AI hoặc suy diễn loại project từ brief.

`source/config/workflows/software-development.v1.json` là template hệ thống `software-development@1.0.0`, scope `system`, chỉ áp dụng cho `software`, `web`, `mobile`, `api`. Có đúng mười phase theo prompt: Discovery & Requirement Analysis; Product Specification; Technical Architecture; Database & Data Design; UI/UX Design; Project Foundation; Feature Development; Testing & Quality Assurance; Deployment & Release; Maintenance & Improvement.

Người dùng chọn loại project tường minh. `data`, `content`, `research`, `other` cần template có applicability tương ứng; server từ chối template không phù hợp. UI sao chép template giữ nguyên applicability, không tự đổi template phần mềm thành template cho loại project khác. Owner phải chỉnh phạm vi và applicability khi tạo bản riêng.

Template riêng có scope `project`, key, semantic version, applicability và toàn bộ định nghĩa phase/graph. DTO strict, giới hạn 50 phase, 500 dependency, 30 inputs/deliverables/criteria mỗi phase. Không nhận status, ID hoặc owner từ JSON template. Cùng project/key/version không thể ghi đè; đổi nội dung phải tạo version mới. Template hệ thống chỉ được seed bằng migration. Phiên bản tùy chỉnh chỉ được sử dụng trong project tạo nó.

Một project có một roadmap, gắn template/version gốc và loại project đã chọn. Mỗi phase có ID ổn định, key, order, title, objective, typed inputs, deliverables, acceptance criteria, status và output do owner nhập. `phase_dependencies` lưu riêng mỗi cạnh, gồm lý do; không suy ra dependency từ số thứ tự. Reorder không thay đổi prerequisite. Graph validator kiểm tra key/order/edge trùng, tham chiếu thiếu, self-dependency, cycle trên cả graph rời rạc. Input `phase_output` phải trỏ deliverable có thật và có dependency trực tiếp tương ứng.

Kahn layers được hiển thị thành các nhóm phối hợp. Phase cùng nhóm không có đường phụ thuộc nhau và có thể làm song song nếu đủ đầu vào. Các cạnh hiển thị trên từng card chỉ ra phần bắt buộc tuần tự và lý do. Ví dụ: Technical Architecture và UI/UX Design có thể song song sau Product Specification; Data Design cần Technical Architecture; Foundation chờ cả Data Design và UI/UX. Nhóm không tạo barrier mới: phase không cần chờ những phase độc lập khác trong nhóm trước.

## Required inputs và phase prompt gate

Các loại input được kiểm tra từ dữ liệu server, không nhận cờ `ready`/`inputsComplete` từ client:

| Input                    | Điều kiện đủ                                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `brief`                  | Brief ghép từ văn bản và các trường cấu trúc có nội dung                                                             |
| `confirmed_requirements` | Có requirement `confirmed`; pending/assumed/rejected không thay thế                                                  |
| `document`               | Đúng doc type trong project; head approved, có Markdown, không stale và payload context digest bằng context hiện tại |
| `phase_output`           | Prerequisite Approved và có nội dung cho đúng deliverable key                                                        |

Mọi dependency phải `Approved`. `Skipped` không thay thế Approved (BR-002). Clarification bắt buộc chưa confirmed cũng chặn phase. Input tùy chọn không chặn. Tài liệu legacy thiếu metadata digest phải được sinh/duyệt lại trước khi dùng như required document input. Một head draft mới không tự dùng lại approved version cũ để vượt gate.

`assertCanGeneratePhasePrompt` chỉ cho Ready/Running và kiểm tra lại đầy đủ prerequisites/inputs. `GET .../prompt-readiness` trả `409 PREREQUISITE_NOT_MET` cùng blocker khi thiếu. Readiness là kết quả tại thời điểm đọc, không phải token cho phép bỏ qua kiểm tra sau này. Prompt 22 phải gọi lại gate trong transaction tạo snapshot, ngay trước khi dispatch; không chỉ dựa vào response preflight/UI.

## Chuyển trạng thái

Các trạng thái lưu đúng casing của Prompt 21. Bảng này thay thế sơ đồ trạng thái lowercase dự kiến trong tài liệu thiết kế cũ cho phần đã triển khai:

| Từ       | Được chuyển tới                    |
| -------- | ---------------------------------- |
| Draft    | Ready, Blocked, Skipped            |
| Ready    | Running, Draft, Blocked, Skipped   |
| Running  | Review, Blocked, Failed            |
| Review   | Approved, Running, Blocked, Failed |
| Approved | Terminal                           |
| Blocked  | Draft, Ready, Skipped              |
| Failed   | Draft, Ready, Skipped              |
| Skipped  | Draft                              |

Ready/Running/Review/Approved đều kiểm tra prerequisites và inputs hiện tại. Review/Approved cần đủ nội dung deliverable. Owner xác nhận tường minh và ghi note cho mỗi transition; không auto approve, auto skip hoặc tự chuyển Running. Acceptance criteria hiển thị để owner kiểm tra, server chỉ kiểm tra sự hiện diện của deliverable và các gate cấu trúc, không tự kết luận chất lượng nội dung. Output chỉ sửa khi Running; quay Review → Running để sửa. Approved giữ nguyên.

Status lưu là trạng thái do owner chọn; blockers/readiness được tính lại lúc đọc và ghi. Do đó một phase Ready có thể hiển thị đang bị chặn sau khi nguồn thay đổi, và không thể tiếp tục/generate prompt qua gate. Tự đánh dấu downstream review và snapshot/version artifact thuộc Prompt 22.

Chỉnh cấu trúc roadmap bằng JSON chỉ được khi mọi phase Draft/Blocked. Giữ ID theo phase key, đưa tất cả về Draft, xóa outputs nháp để không tái dùng kết quả sai phạm vi; UI nêu rõ tác động trước nút lưu. Template gốc vẫn bất biến. Các mutation dùng `expectedRevision`; hai tab ghi cùng revision chỉ một request thắng. Conflict giữ nguyên JSON editor trên UI. Thao tác tạo roadmap lần hai trả 409, không nhân đôi phase.

## Persistence, security và migration

Migration `drizzle/0008_workflow_generator.sql` và snapshot/journal thêm năm bảng:

- `workflow_templates`: phiên bản template và scope project/system; unique version, immutable trigger.
- `project_workflows`: một header/project, template FK, project type, revision dương; trigger chặn template của project khác.
- `project_phases`: phase fields, một key/project, composite unique `(project_id,id)`, check status/order.
- `phase_dependencies`: unique edge, self check, hai composite FK giữ cả hai đầu trong cùng project. Recursive trigger gia cố chống cycle; khóa project để serialize graph writes.
- `workflow_events`: append-only, revision unique/project, action, phase key, from/to, note, actor và timestamp. Đây là lịch sử thao tác Prompt 21; chưa phải snapshot/version của output cho Prompt 22.

Unique index `(project_id,id)` được tạo trước dependency FK. Toàn bộ chuỗi migration đã chạy trên PostgreSQL loopback cô lập. Seed DB được đối chiếu chính xác với JSON template trong integration test.

Repository khóa project theo ID/owner, dùng share lock khi đọc và update lock khi ghi; scope mọi truy vấn theo project. Lưu graph/phase/event/revision trong cùng transaction. Project archived chỉ đọc, kể cả endpoint prompt-readiness không cho phép chuẩn bị prompt. RLS chỉ cho authenticated đọc dữ liệu project của mình và template hệ thống; quyền DML của PUBLIC/anon/authenticated bị thu hồi. Server dùng kết nối trusted như các module hiện có. Không thay đổi secrets hoặc chạy migration lên Supabase đích.

## UI và API

Tab **Roadmap** tại `/projects/{projectId}/roadmap` tái sử dụng App Shell, ProjectHeader, Button/Badge và kiểu trường hiện có. Có empty/loading/error/archive states, board responsive, dependency reasons, blockers, input links, deliverables, criteria, status note, template/version và event history. Template và graph JSON editors phục vụ tùy chỉnh có kiểm tra ở server. Không thêm UI chạy code/deploy hoặc nút sinh prompt chưa được triển khai.

Tất cả endpoint yêu cầu session và owner; trả envelope Workspace hiện có:

| Method / path dưới `/api/projects/{projectId}` | Hành vi                                                                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/roadmap`                                 | Project, roadmap hoặc null, templates, presentation/readiness và events                                                                     |
| POST `/roadmap`                                | `{ projectType, templateId? }`; template hệ thống mặc định khi không truyền ID; 201                                                         |
| PATCH `/roadmap`                               | `{ expectedRevision, phases, dependencies }`; chỉnh graph trong draft; 200                                                                  |
| GET `/workflow-templates`                      | Catalog hệ thống và template riêng project                                                                                                  |
| POST `/workflow-templates`                     | Strict template JSON scope project; tạo version bất biến; 201                                                                               |
| PATCH `/phases/{phaseId}`                      | `{ action:'transition', expectedRevision, status, note }` hoặc `{ action:'outputs', expectedRevision, outputs:[{deliverableKey,content}] }` |
| GET `/phases/{phaseId}/prompt-readiness`       | Kiểm tra gate hiện tại; đủ trả `{ eligible:true, revision, phaseId }`, thiếu trả 409                                                        |

400 cho DTO/template/graph không hợp lệ (cycle dùng `INVALID_DEPENDENCY_CYCLE`), 401 chưa đăng nhập, 404 cross-owner/cross-project, 409 conflict/archive/transition/prerequisites. Chưa có `/roadmap/generate`, global `/workflow-templates`, `/phases/{id}/prompt` hoặc snapshot API; các route cũ trong bản thiết kế là dự kiến cho bước sau.

## Kiểm chứng

Các test mới gồm domain rules, component board và HTTP/PostgreSQL integration. Bao phủ template applicability/version/scope, self/cyclic/disconnected graphs, input references, Approved prerequisite, required/optional inputs, current document head/context drift, lifecycle, deliverables, prompt gate, graph edits, concurrent revision, archive, cross-owner/project, RLS và DB triggers. Các integration suite Workspace/Execution hiện có được chạy lại trên database riêng để kiểm tra hồi quy với toàn bộ migration chain.

Kết quả cuối cùng được ghi trong phần checkpoint mới của `docs/handover/current-project-state.md`. Migration đích và authenticated browser E2E với Supabase thật chưa nằm trong kiểm chứng local; không suy ra production readiness từ fixture tests. UI roadmap được kiểm tra qua component tests; browser suite hiện có chỉ bao phủ foundation smoke.

| Kiểm tra thực chạy                                      | Kết quả                                                                     |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm lint`                                             | PASS, không warning                                                         |
| `pnpm typecheck` và TypeScript trong build              | PASS                                                                        |
| `pnpm test` với ba database PostgreSQL cô lập           | 114/114 tests, 30 files PASS; 25 integration, 89 unit/component, không skip |
| Test mới Prompt 21                                      | 28 PASS: 17 domain, 4 component, 7 HTTP/PostgreSQL                          |
| `pnpm build`                                            | PASS; còn cảnh báo middleware convention đã có trước                        |
| `pnpm exec drizzle-kit generate --name workflow_verify` | No schema changes, nothing to migrate                                       |
