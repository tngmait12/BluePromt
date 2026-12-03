# Endpoint Contracts — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [api-overview.md](file:///d:/Project/BluePromt/docs/api/api-overview.md), [error-catalog.md](file:///d:/Project/BluePromt/docs/api/error-catalog.md), [openapi.yaml](file:///d:/Project/BluePromt/docs/api/openapi.yaml)

---

## Nhóm 1: Auth, Profile & Preferences

### 1.1 `POST /api/auth/logout`

- **Auth & AuthZ**: Authenticated User (`session.user.id`).
- **Request**: Empty body `{}`.
- **Success (`200`)**: `{ "ok": true, "data": { "loggedOut": true } }`.
- **Errors**: `401 AUTH_REQUIRED`.
- **Validation / Idempotency**: Idempotent (gọi lại khi đã logout trả `401` hoặc redirect `/auth`).
- **Rate Limit**: Standard auth limit.
- **Audit Event**: `user_logged_out`.

### 1.2 `GET /api/me`

- **Auth & AuthZ**: Authenticated User (`user_profiles.id === session.user.id`).
- **Request**: None.
- **Success (`200`)**: `{ id, email, displayName, experienceMode, onboardingCompleted, preferences }`.
- **Errors**: `401 AUTH_REQUIRED`.
- **Audit Event**: None (read-only).

### 1.3 `PATCH /api/me/preferences`

- **Auth & AuthZ**: Authenticated User (`user_profiles.id === session.user.id`).
- **Request**: `{ displayName?, experienceMode?: 'general'|'technical', onboardingCompleted?, defaultProviderSlug?, defaultModelSlug?, defaultLocale?: 'vi'|'en', defaultExportFormat?: 'markdown'|'json' }`.
- **Validation**: Zod enum check; nếu truyền `defaultModelSlug` phải tồn tại và active trong `ai_models`.
- **Success (`200`)**: Updated profile + preferences object.
- **Errors**: `400 VALIDATION_ERROR`, `401 AUTH_REQUIRED`.
- **Idempotency**: Naturally idempotent (`PATCH`).
- **Audit Event**: `onboarding_completed` (nếu chuyển `false -> true`), `preferences_updated`.

---

## Nhóm 2: Prompt Studio (Analyze, Optimize, Evaluate, CRUD, Version, Export)

### 2.1 `GET /api/prompts`

- **Auth & AuthZ**: Authenticated User; lọc cứng `WHERE user_id = session.user.id`.
- **Pagination / Filter / Sort**: `?limit=20&cursor=...&search=...&taskType=...&tag=...&archived=false&sortBy=updatedAt&sortOrder=desc`.
- **Validation**: `limit` `1..100`, `sortOrder` `asc|desc`.
- **Success (`200`)**: `{ items: PromptSummary[], meta: { pagination: { nextCursor, hasMore } } }`.
- **Errors**: `400 VALIDATION_ERROR`, `401 AUTH_REQUIRED`.

### 2.2 `POST /api/prompts`

- **Auth & AuthZ**: Authenticated User (`prompts.user_id = session.user.id`).
- **Request**: `{ title, description?, taskType, content, systemPrompt?, sourceType?: 'manual'|'generated', naturalLanguageRequest? }`.
- **Validation**: `title` `1..120` chars; `content` `1..20000` chars (hoặc `naturalLanguageRequest` nếu `sourceType='generated'`); tự trích xuất `variables_schema` hợp lệ `^[a-zA-Z_][a-zA-Z0-9_]*$`.
- **Idempotency**: Hỗ trợ `Idempotency-Key` (tránh tạo 2 prompt trùng khi double-click).
- **Rate Limit / Quota**: Kiểm tra `QuotaGuard` nếu `sourceType='generated'`.
- **Success (`201`)**: `{ prompt, latestVersion }` (`version_number = 1`).
- **Errors**: `400 VALIDATION_ERROR`, `401`, `429 QUOTA_EXCEEDED`, `502 INVALID_AI_STRUCTURED_OUTPUT`.
- **Audit Event**: `prompt_created`, `prompt_version_saved`.

### 2.3 `GET /api/prompts/{promptId}`

- **Auth & AuthZ**: Owner only (`prompts.user_id === session.user.id`).
- **Success (`200`)**: `{ prompt, latestVersion, tags[] }`.
- **Errors**: `401`, `403 FORBIDDEN_RESOURCE` / `404 RESOURCE_NOT_FOUND`.

### 2.4 `POST /api/prompts/{promptId}/analyze`

- **Auth & AuthZ**: Owner only (`prompts.user_id === session.user.id`).
- **Request**: `{ contentOverride?: string, taskType?: string }`.
- **Validation**: `contentOverride` <= `20000` chars; kiểm tra capability structured output.
- **Rate Limit / Quota**: Áp dụng `QuotaGuard` (`ai_task: ambiguity_detection`).
- **Success (`200`)**: `AmbiguityDetectionOutput` (`overallClarityScore`, `ambiguities[]`, `missingInformation[]`). Không tự sửa prompt.
- **Errors**: `400`, `401`, `403/404`, `429 QUOTA_EXCEEDED`, `502 INVALID_AI_STRUCTURED_OUTPUT`.
- **Audit Event**: `prompt_analyzed`.

### 2.5 `POST /api/prompts/{promptId}/optimize`

- **Auth & AuthZ**: Owner only.
- **Request**: `{ rawPrompt, taskType, clarifications?: Array<{ question, answer, status }>, autoSaveVersion?: boolean }`.
- **Rate Limit / Quota**: Áp dụng `QuotaGuard` (`ai_task: prompt_optimization`).
- **Idempotency**: Hỗ trợ `Idempotency-Key`.
- **Success (`200`)**: `{ generated: PromptOptimizationOutput, savedVersion?: PromptVersion }`.
- **Errors**: `400`, `401`, `403/404`, `429`, `502`.
- **Audit Event**: `prompt_generated`, (và `prompt_version_saved` nếu `autoSaveVersion=true`).

### 2.6 `POST /api/prompts/{promptId}/evaluate`

- **Auth & AuthZ**: Owner only.
- **Request**: `{ versionNumber?: number, contentOverride?: string }`.
- **Rate Limit / Quota**: Áp dụng `QuotaGuard` (`ai_task: prompt_evaluation`).
- **Success (`200`)**: `{ overallScore, dimensions[], weaknesses[] }`.
- **Audit Event**: `prompt_evaluated`.

### 2.7 `GET /api/prompts/{promptId}/versions` & `POST /api/prompts/{promptId}/versions`

- **Auth & AuthZ**: Owner only.
- **`GET`**: Danh sách `prompt_versions` (bất biến) theo `versionNumber DESC` (có pagination).
- **`POST`**: Tạo `prompt_versions` mới (`versionNumber = latest + 1`, `sourceType = 'manual'`). Request: `{ content, systemPrompt?, changeSummary? }`.
- **Idempotency**: `Idempotency-Key` (hoặc kiểm tra nội dung giống hệt version gần nhất trả `200` không tạo bản trùng).
- **Audit Event**: `prompt_version_saved`.

### 2.8 `POST /api/prompts/{promptId}/versions/{versionNumber}/restore`

- **Auth & AuthZ**: Owner only.
- **Behavior**: Không ghi đè bản hiện tại; tạo `prompt_versions` mới (`sourceType = 'restored'`) sao chép nội dung từ `versionNumber` mục tiêu.
- **Success (`201`)**: `{ restoredVersion }`.
- **Audit Event**: `prompt_restored`.

### 2.9 `POST /api/prompts/{promptId}/archive` & `GET /api/prompts/{promptId}/export`

- **`POST /archive`**: Request `{ archived: boolean }` -> cập nhật `archived_at`. Audit: `prompt_archived` / `prompt_unarchived`.
- **`GET /export?format=markdown|json&includeLatestExecution=false`**: Trả file `.md` hoặc `.json` sạch (không chứa secrets). Audit: `prompt_exported`.

---

## Nhóm 3: Prompt Execution, Stream, Cancel & History

### 3.1 `POST /api/prompts/{promptId}/execute`

- **Auth & AuthZ**: Owner only (`prompts.user_id === session.user.id`).
- **Request**: `{ versionNumber: number, provider: 'openai'|'anthropic'|'google', modelId: string, variables: Record<string, string>, stream?: boolean }`. MVP nhận phiên bản Studio đã lưu. Phase execution thuộc V1.1.
- **Validation**:
  - `versionNumber` phải tồn tại; mọi biến bắt buộc trong `variables_schema` phải có giá trị.
  - Kiểm tra `discoverCapabilities(modelId)` và token budget.
- **Idempotency**. Header `Idempotency-Key` bắt buộc. Cùng owner/key/payload trả `200 application/json` với `replayed: true` và execution hiện hữu, kể cả request ban đầu là SSE. Cùng key với payload khác trả `409 CONFLICT_STATE`.
- **Rate Limit / Quota**: Bắt buộc qua `QuotaGuard`.
- **Success**. `200 text/event-stream` cho lượt SSE mới, cùng header `X-Execution-Id`, hoặc `200 application/json` khi `stream: false` hay replay. [Streaming contract](streaming-contract.md)
- **Errors**: `400`, `401`, `403/404`, `422 MODEL_CAPABILITY_MISMATCH`, `429 QUOTA_EXCEEDED`, `429 PROVIDER_RATE_LIMIT`, `502/504`.
- **Audit Event**: `execution_started`, `execution_succeeded` | `execution_failed` | `execution_cancelled`.

### 3.2 `GET /api/executions` & `GET /api/executions/{executionId}`

- **Auth & AuthZ**: Owner only (`prompt_executions.user_id === session.user.id`).
- **Pagination / Filter**: `?limit=20&cursor=...&promptId=...&status=succeeded|failed|cancelled`.
- **Success (`200`)**: Trả `prompt_executions` kèm `promptVersionId`, `provider`, `model`, `contextSnapshotId`, `usage`, `latencyMs`.

### 3.3 `POST /api/executions/{executionId}/cancel`

- **Auth & AuthZ**: Owner only.
- **Idempotency**: Idempotent (nếu đã `cancelled` hoặc `succeeded` trả trạng thái hiện tại, không lỗi).
- **Success (`200`)**. Trả `{ executionId, status, execution }`. Lượt đang chạy có thể trả `running` và `execution.cancelRequested: true` trong khi worker đang xử lý abort.
- **Audit Event**: `execution_cancelled`.

---

## Nhóm 4: Development Workspace (Projects, Requirements, Clarifications, Decisions, Documents)

### 4.1 `GET /api/projects` & `POST /api/projects`

- **Auth & AuthZ**: `projects.user_id === session.user.id`.
- **`GET`** trả `{ projects }` theo thời gian cập nhật giảm dần. `?status=active|archived` lọc theo trạng thái. Khi bỏ bộ lọc, API trả cả hai trạng thái.
- **`POST`** nhận `{ name, brief?, briefDetails? }` và trả `{ project }` với `briefRevision` ban đầu. `brief` nhận văn bản dán thủ công. `briefDetails` gồm `description`, `vision` và các mảng `targetUsers`, `platforms`, `constraints`, `goals`.

### 4.2 `GET /api/projects/{projectId}` & `PATCH /api/projects/{projectId}`

- **Auth & AuthZ**: Owner via `projects.user_id === session.user.id`.
- **`PATCH`** nhận `{ name?, brief?, briefDetails?, expectedRevision, expectedUpdatedAt? }` để sửa, hoặc `{ status: 'archived' }` để lưu trữ. Khi thay brief có cấu trúc, gửi toàn bộ `briefDetails`. Brief thay đổi làm tăng `briefRevision`. Dữ liệu cũ hoặc thao tác ghi vào dự án đã lưu trữ trả `409 CONFLICT_STATE`. Gọi lại archive trả cùng project và `archivedAt`.

### 4.3 `/api/projects/{projectId}/requirements`

- **Auth & AuthZ**: Owner via `projects`.
- **`GET`** trả `{ project, requirements, analysis, readiness }`. `analysis` và `readiness` có giá trị `null` khi brief hiện tại chưa được phân tích.
- **`POST .../requirements`**, **`PATCH .../requirements/{requirementId}`** nhận `{ category, title, description, priority, status?, decisionId?, expectedUpdatedAt? }`, trả `{ requirement }`. `status` nhận `pending`, `assumed`, `confirmed` hoặc `rejected`. Server cấp mã ổn định, kiểm tra `decisionId` thuộc cùng project và dùng `null` khi bỏ liên kết.
- **`GET .../requirements/{requirementId}`** trả `{ requirement, history }` với nội dung trước và sau, người thay đổi và thời điểm.
- **`POST .../requirements/extract`** nhận `{ locale?: 'vi'|'en', expectedRevision?: number }`. Chạy các tác vụ phân tích trên brief đã lưu và trả cấu trúc như `GET`. Kết quả cho cùng revision được dùng lại.
- **`POST .../requirements/extract/{analysisId}/{code}`** nhận `{ action: 'accept', requirement: { category, title, description, priority } }` hoặc `{ action: 'discard' }`. Accept lưu item với `pending`, hoặc `assumed` cho nhóm giả định. Cả hai thao tác trả cấu trúc như `GET`.

### 4.4 `/api/projects/{projectId}/clarifications`

- **Auth & AuthZ**: Owner via `projects`.
- **`GET`** trả `{ analysisId, questions, issues, readiness }` cho brief hiện tại.
- **`POST .../{questionId}/answer`** nhận `{ resolutionStatus: 'Confirmed'|'Assumed'|'Rejected', expectedAnswerId: UUID|null, answerText?: string, suggestionId?: UUID }`. `Confirmed` cần câu trả lời hoặc phương án thuộc chính câu hỏi. `Assumed` chỉ dùng cho câu hỏi tùy chọn. Server lấy actor từ session và ghi answer, decision và history trong một transaction.
- **`POST .../continue`** nhận `{ analysisId, useDefaults }`. Trả `{ analysisId, readiness, context }` khi các câu hỏi bắt buộc đã `Confirmed`. `useDefaults: true` ghi các mặc định còn `Pending` thành `Assumed`. Khi còn blocker, trả `409 PREREQUISITE_NOT_MET` kèm các ID câu hỏi cần xác nhận.

### 4.5 `/api/projects/{projectId}/decisions`

- **Auth & AuthZ**: Owner via `projects`.
- **`GET`** trả `{ project, decisions }` kèm lịch sử append-only và cờ `isCurrent` cho quyết định từ brief hiện tại. Trang Decisions lọc theo trạng thái.
- **`POST`** nhận `{ topic, decisionText?, status?, rationale?, impact?, changeReason? }`. Trạng thái mặc định là `Pending`.
- **`PATCH .../decisions/{decisionId}`** nhận các trường tương tự dưới dạng tùy chọn và `expectedUpdatedAt?`. `Confirmed` yêu cầu nội dung. Cả hai thao tác ghi trả `{ decision }` kèm `history`. Sửa nội dung hoặc chủ đề đã xác nhận mà bỏ `status` đưa quyết định về `Pending`.
- Quyết định từ câu hỏi làm rõ cập nhật qua `/clarifications/{questionId}/answer` để đồng bộ câu trả lời, lịch sử và continuation.

### 4.6 `GET /api/projects/{projectId}/documents` và `GET .../documents/{documentId}`

- **Auth & AuthZ**: Owner via `projects`.
- Trả `{ project, documents }` hoặc `{ project, document }`. Tài liệu có `latestVersionNumber`, `contextStale` và `latestVersion` gồm nội dung, trạng thái duyệt và thời điểm tạo. ID thuộc project khác trả `404`.

### 4.7 `GET /api/projects/{projectId}/context`

- Trả `{ project, sourceBrief, readiness, requirements, decisions, notes }` từ cùng một project của actor. Yêu cầu và quyết định được nhóm theo trạng thái. Chỉ đọc ghi chú đang hoạt động và quyết định làm rõ của brief hiện hành.

---

## Nhóm 5: Specification Generation

### 5.1 `POST /api/projects/{projectId}/specs/generate`

- **Auth & AuthZ**: Owner via `projects`.
- **Request**: `{ docType: 'prd' | 'tech_spec' }` (`tech_spec` thuộc V1.1).
- **Idempotency**: Hỗ trợ `Idempotency-Key`.
- **Rate Limit / Quota**: Áp dụng `QuotaGuard`.
- **Behavior**: Nạp `ProjectContext`, phân tách rõ `Confirmed` vs `Assumed`/`Pending`, gọi AI (`product_spec_generation` / `technical_spec_generation`), validate qua Zod và tạo `document_versions` mới.
- **Audit Event**: `document_generated`.

---

## Nhóm 6: Workflow Templates, Phases, Dependencies, Phase Prompts & Approvals _(V1.1)_

### Triển khai Prompt 21 (2026-12-03)

Các endpoint thực tế dưới `/api/projects/{projectId}` dùng session/owner scope và envelope Workspace. Project archived chỉ đọc. Template và graph DTO strict; contract đầy đủ ở `src/modules/context-workflow/domain/workflow-contract.ts` và [báo cáo Sprint 6](../implementation/sprint-6-workflow-generator.md).

| Method / path                            | Input / output                                                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/roadmap`                           | Project, roadmap/null, template catalog, dependency layers, blockers và lịch sử events                                                           |
| POST `/roadmap`                          | `{ projectType, templateId? }`; tạo từ template phù hợp, 201; đã có roadmap trả 409                                                              |
| PATCH `/roadmap`                         | `{ expectedRevision, phases, dependencies }`; chỉ khi mọi phase Draft/Blocked; 200                                                               |
| GET `/workflow-templates`                | Catalog system và custom chỉ của project hiện tại                                                                                                |
| POST `/workflow-templates`               | `{ key, version, title, scope:'project', applicability:{projectTypes,description}, phases, dependencies }`; 201; version bất biến                |
| PATCH `/phases/{phaseId}`                | `{ action:'transition', expectedRevision, status, note }` hoặc `{ action:'outputs', expectedRevision, outputs:[{deliverableKey,content}] }`; 200 |
| GET `/phases/{phaseId}/prompt-readiness` | Đủ gate trả `{eligible:true, revision, phaseId}`; thiếu trả 409 `PREREQUISITE_NOT_MET`; không sinh prompt                                        |

Status: `Draft`, `Ready`, `Running`, `Review`, `Approved`, `Blocked`, `Failed`, `Skipped`. Ready/Running/Review/Approved kiểm tra dependency Approved và required inputs từ server. Review/Approved cần đủ deliverables. Cycle trả 400 `INVALID_DEPENDENCY_CYCLE`; self/dangling/duplicate graph trả 400; version conflict/invalid transition/archive trả 409. Cross-owner/project trả 404.

### Triển khai Prompt 22 (2026-12-03)

`GET /api/projects/{projectId}/phases/{phaseId}` trả detail và lịch sử prompt/snapshot/output theo phase. Roadmap trả `contextStale` và blockers trên từng item của `presentation.phases`. Các endpoint ghi bên dưới dùng `expectedRevision` của roadmap. Các lần gọi đồng thời vào cùng revision chỉ ghi thành công một lần.

| POST dưới `/api/projects/{projectId}/phases/{phaseId}` | Input và kết quả                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `/prompt`                                              | `{ expectedRevision, selection?: { requirementIds?, decisionIds? }, budget? }` → 201, prompt version liên kết snapshot bất biến |
| `/outputs`                                             | `{ expectedRevision, phasePromptId, executionId?, outputs?, note }` → 201, output version chuyển sang review                    |
| `/approve`                                             | `{ expectedRevision, outputId, decision, note }` → 201, output version có phê duyệt, yêu cầu sửa hoặc từ chối                   |
| `/reopen`                                              | `{ expectedRevision, note }` → 200, mở lại phase `Approved` cần review khi đủ prerequisite                                      |

Execution gắn phase trả `phaseContext` gồm `projectId`, `phaseId`, `phasePromptId`, `contextSnapshotId` cùng `promptVersionId` hiện có. Xem [báo cáo triển khai](../implementation/sprint-6-context-and-approval.md) để biết rule chọn nguồn, versioning và mã lỗi.

### Triển khai Prompt 23 (2026-12-03)

| Method dưới `/api/projects/{projectId}/phases/{phaseId}` | Input và kết quả |
| --- | --- |
| GET `/runs` | 200 với `{ enabled, runs }` trong envelope Workspace. Mỗi lượt gồm trạng thái, step, generation, thời hạn, trace đã lọc và tham chiếu bản nháp khi có. |
| POST `/runs` | 202 với `{ id }`. `start` cần `Idempotency-Key` và `{ action, expectedRevision, phasePromptId, provider, modelId }`. `resume` và `cancel` cần `{ action, runId, generation }`. |

Lệnh kiểm tra session, owner, phase thuộc project và trạng thái lưu trữ. Request sai trả 400, không có session trả 401, vượt scope trả 404 và xung đột trạng thái, generation hoặc idempotency trả 409. Khi runner chưa được kích hoạt, start/resume trả 503. `/outputs` của lượt đang chờ duyệt phải tham chiếu execution đã tạo bản nháp của lượt đó. `/approve` ghi review và hoàn tất wait checkpoint trong cùng transaction. Chi tiết trạng thái và vận hành trong [báo cáo Prompt 23](../implementation/sprint-6-durable-workflows.md).

### 6.1 `GET /api/workflow-templates`

- **Auth & AuthZ**: Authenticated User (catalog read-only `is_active = true`).

### 6.2 `POST /api/projects/{projectId}/roadmap/generate`

- **Auth & AuthZ**: Owner via `projects`.
- **Behavior**: Gọi `roadmap_generation`, validate DAG không có chu trình (`400 INVALID_DEPENDENCY_CYCLE` nếu lỗi) và lưu `project_phases` + `phase_dependencies`. Audit: `roadmap_generated`.

### 6.3 Đọc phase và snapshot

`GET /api/projects/{projectId}/roadmap` liệt kê phase. `GET /api/projects/{projectId}/phases/{phaseId}` đọc các snapshot bất biến của phase.

---

## Nhóm 7: AI Provider / Model Listing & Recommendation

### 7.1 `GET /api/ai/providers` & `GET /api/ai/models`

- **Auth & AuthZ**: Authenticated User (catalog read-only `is_enabled = true`; **không trả `secret_env_var_name` hoặc bất kỳ key nào**).
- **Filter**: `?provider=openai|anthropic|google&supportsStructuredOutput=true`.

### 7.2 `POST /api/ai/recommend`

- **Auth & AuthZ**: Authenticated User.
- **Request**: `{ taskType, requireStructuredOutput?, estimatedInputTokens? }`.
- **Success (`200`)**: `{ recommendedModel, alternatives[] }` dựa trên `ai_task_configs` và `ai_model_capabilities`.

---

## Nhóm 8: Usage & Quota

### 8.1 `GET /api/usage/quota`

- **Auth & AuthZ**: Authenticated User (`usage_quotas.user_id === session.user.id`).
- **Success (`200`)**. `{ dailyRequestLimit, dailyRequestsUsed, dailyResetsAt, monthlyTokenLimit, monthlyTokensAccounted, monthlyResetsAt }`. Giữ alias `monthlyTokensUsed` và `resetAt` để tương thích. Ngân sách tháng bao gồm reservation chưa đối soát.

### 8.2 `GET /api/usage/history`

- **Auth & AuthZ**: Authenticated User (`usage_records.user_id === session.user.id`).
- **Pagination / Filter**: `?limit=20&cursor=...&from=...&to=...`.
