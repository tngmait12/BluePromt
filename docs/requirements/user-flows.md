# User Flows (Flow A → Flow L) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [functional-specification.md](file:///d:/Project/BluePromt/docs/requirements/functional-specification.md), [business-rules.md](file:///d:/Project/BluePromt/docs/requirements/business-rules.md)

---

## FLOW-A: Đăng ký, đăng nhập, logout, session expiry và onboarding
- **Liên kết FR**: `FR-UM-001`, `FR-UM-002`, `FR-UM-003`, `FR-UM-004` | **Release**: MVP/V1.0

```mermaid
flowchart TD
    A1["User truy cập /auth"] --> A2{"Đã có tài khoản?"}
    A2 -->|"Chưa"| A3["Đăng ký (Email/Password hoặc OAuth)"]
    A2 -->|"Rồi"| A4["Đăng nhập"]
    A3 --> A5["Tạo user_profiles mặc định (experience_mode='general')"]
    A4 --> A6{"Đã hoàn tất onboarding?"}
    A5 --> A7["Onboarding: chọn experience_mode & default provider"]
    A6 -->|"Chưa"| A7
    A6 -->|"Rồi"| A8["Vào Prompt Studio / Workspace"]
    A7 --> A8
    A8 --> A9{"Session hết hạn?"}
    A9 -->|"Có"| A10["Server trả 401 -> Giữ draft local, yêu cầu re-auth"]
    A8 --> A11["Logout -> Hủy session & về /auth"]
```

- **Actor & Preconditions**: Guest chưa xác thực (cho đăng ký/đăng nhập) hoặc Authenticated User (cho onboarding/logout/session expiry).
- **Trigger**: User truy cập route được bảo vệ, nhấn Sign Up / Sign In / Log Out, hoặc token phiên hết hạn khi gửi request.
- **Main Success Path**:
  1. User đăng ký hoặc đăng nhập qua Supabase Auth.
  2. Server xác thực thành công, kiểm tra `user_profiles`; nếu chưa có thì khởi tạo với `experience_mode = 'general'` (`Assumed`).
  3. Nếu `onboarding_completed = false`, hiển thị bước onboarding cho phép chọn `experience_mode` (`general` | `technical`), `default_locale`, `default_provider`.
  4. User lưu preferences và điều hướng vào Prompt Studio.
  5. Khi user nhấn Logout, server thu hồi session và xóa auth cookies.
- **Alternative / Exception Paths**:
  - *Email đã tồn tại / sai mật khẩu*: Trả thông báo lỗi chung an toàn, không lộ thông tin nhạy cảm.
  - *Session expiry khi đang soạn thảo*: Request tới server trả `401 AUTH_REQUIRED`; client giữ nguyên nội dung draft tạm trong bộ nhớ/local state và mở modal đăng nhập lại để không mất công sức soạn thảo.
- **Data Created / Updated**: Tạo/cập nhật `user_profiles` (`experience_mode`, `default_provider`, `default_model`, `onboarding_completed`).
- **Authorization Rules**: Route ứng dụng yêu cầu session hợp lệ ở server; profile chỉ cho phép `user_profiles.id === session.user.id`.
- **Events / Audit Trail**: `user_signed_up`, `user_logged_in`, `onboarding_completed`, `user_logged_out`, `session_expired`.
- **Acceptance Criteria**: `AC-A-01` đến `AC-A-04`.

---

## FLOW-B: Tạo prompt từ yêu cầu tự nhiên
- **Liên kết FR**: `FR-PS-001`, `FR-PS-005`, `FR-PS-006` | **Release**: MVP/V1.0

- **Actor & Preconditions**: Authenticated User đang ở Prompt Studio.
- **Trigger**: User nhập mô tả nhu cầu tự nhiên (ví dụ: "Viết email từ chối ứng viên lịch sự") và nhấn "Create / Draft Prompt".
- **Main Success Path**:
  1. Client validate input không rỗng và nằm trong giới hạn ký tự.
  2. Server kiểm tra auth + quota (`FLOW-L`).
  3. Hệ thống phân loại `task_type` (do user chọn hoặc auto-classify) và gọi AI Provider Adapter (`Generate Prompt` từ yêu cầu tự nhiên) với system instruction cô lập input user là untrusted data.
  4. Output trả về được validate qua Zod (`title`, `task_type`, `content`, `variables_schema`).
  5. Hệ thống tạo bản ghi `prompts` mới và `prompt_versions` (`version_number = 1`, `source_type = 'generated'`), hiển thị trên Prompt Editor.
- **Alternative / Exception Paths**:
  - *User muốn tự viết từ trang trắng*: Bỏ qua bước gọi AI, lưu trực tiếp `prompt_versions` v1 với `source_type = 'manual'`.
  - *AI output sai schema*: Retry tối đa 1 lần; nếu vẫn lỗi trả `INVALID_AI_STRUCTURED_OUTPUT`, giữ nguyên input tự nhiên để user thử lại.
- **Data Created / Updated**: Tạo `prompts` và `prompt_versions` (`v1`).
- **Authorization Rules**: `prompts.user_id = session.user.id`.
- **Events / Audit Trail**: `prompt_created`, `prompt_version_saved`.
- **Acceptance Criteria**: `AC-B-01` đến `AC-B-03`.

---

## FLOW-C: Phân tích prompt, hiển thị missing information và ambiguity
- **Liên kết FR**: `FR-PS-002`, `FR-RA-002`, `FR-RA-003`, `FR-AP-004` | **Release**: MVP/V1.0

- **Actor & Preconditions**: Authenticated User có nội dung prompt trên Editor hoặc trong Project Brief.
- **Trigger**: User nhấn "Analyze Prompt" (hoặc "Analyze Brief" trong Workspace).
- **Main Success Path**:
  1. Server kiểm tra ownership của `prompt_id` (nếu đã lưu) và quota.
  2. Server đóng gói prompt hiện tại vào vùng untrusted data và gọi AI Analyzer để đánh giá các trục: mục tiêu, ngữ cảnh, ràng buộc, định dạng đầu ra, `missing_information[]`, `ambiguities[]`, và `suggestions[]`.
  3. Server validate JSON trả về bằng Zod schema `PromptAnalysisResultSchema`.
  4. UI hiển thị kết quả phân tích trực quan theo mức độ nghiêm trọng (`high` / `medium` / `low`) mà **không sửa đổi** nội dung prompt hiện tại.
- **Alternative / Exception Paths**:
  - *Prompt quá ngắn hoặc vô nghĩa*: Trả phân tích chỉ rõ thiếu mục tiêu và đề xuất câu hỏi làm rõ (`FLOW-D`).
  - *Provider timeout / lỗi*: Trả `NormalizedAIError`, giữ nguyên prompt đang soạn.
- **Data Created / Updated**: Cập nhật `analysis_result` gắn với bản nháp hiện tại hoặc lưu kèm khi tạo `prompt_versions` mới (không ghi đè version cũ đã khóa).
- **Authorization Rules**: Chỉ chủ sở hữu `prompt_id` được chạy phân tích và xem kết quả.
- **Events / Audit Trail**: `prompt_analyzed`.
- **Acceptance Criteria**: `AC-C-01`, `AC-C-02`.

---

## FLOW-D: Trả lời clarification, chấp nhận/từ chối suggestion
- **Liên kết FR**: `FR-SC-001`, `FR-SC-002`, `FR-PP-004` | **Release**: MVP/V1.0

```mermaid
flowchart LR
    D1["Danh sách câu hỏi Pending + Suggestions"] --> D2{"Hành động của User"}
    D2 -->|"Trả lời & Xác nhận"| D3["Lưu status = Confirmed"]
    D2 -->|"Chấp nhận gợi ý tạm"| D4["Lưu status = Assumed"]
    D2 -->|"Từ chối gợi ý"| D5["Lưu status = Rejected"]
    D2 -->|"Bỏ qua"| D6["Giữ nguyên status = Pending"]
    D3 --> D7["Cập nhật Prompt / Project Context"]
    D4 --> D7
```

- **Actor & Preconditions**: Authenticated User vừa nhận kết quả từ `FLOW-C` (trong Prompt Studio hoặc Development Workspace).
- **Trigger**: User chọn trả lời câu hỏi làm rõ hoặc nhấn Accept / Reject trên một suggestion.
- **Main Success Path**:
  1. Hệ thống hiển thị từng câu hỏi `Pending` kèm lựa chọn đề xuất.
  2. User nhập câu trả lời hoặc chấp nhận đề xuất:
     - Nếu user xác nhận dứt khoát (Confirm): ghi `status = 'Confirmed'`.
     - Nếu user chọn dùng tạm đề xuất mặc định: ghi `status = 'Assumed'`.
     - Nếu user từ chối: ghi `status = 'Rejected'` và ghi lý do (tùy chọn).
  3. Trong Workspace, các bản ghi được lưu vào `decision_records`; trong Prompt Studio, câu trả lời được dùng làm đầu vào cho bước `FLOW-E` (Optimize/Generate Prompt).
- **Alternative / Exception Paths**:
  - *User bỏ qua tất cả câu hỏi*: Câu hỏi giữ nguyên `Pending`; hệ thống cảnh báo khi sinh spec/prompt rằng vẫn còn thông tin `Pending`.
- **Data Created / Updated**: Tạo/cập nhật `decision_records` (trong Workspace) hoặc `clarification_context` cho lần tối ưu prompt.
- **Authorization Rules**: Kiểm tra `project.user_id === session.user.id`.
- **Events / Audit Trail**: `clarification_answered`, `decision_status_changed`.
- **Acceptance Criteria**: `AC-D-01`, `AC-D-02`.

---

## FLOW-E: Generate prompt, chỉnh sửa, lưu, version, compare và restore
- **Liên kết FR**: `FR-PS-003`, `FR-PS-004`, `FR-PS-005`, `FR-PS-006` | **Release**: MVP/V1.0

- **Actor & Preconditions**: Authenticated User đang mở một `Prompt` trong Prompt Studio.
- **Trigger**: User nhấn "Optimize / Generate Prompt", chỉnh sửa trực tiếp trong Editor, nhấn "Save New Version", "Compare", hoặc "Restore".
- **Main Success Path**:
  1. **Generate**: Hệ thống kết hợp prompt gốc + kết quả phân tích (`FLOW-C`) + câu trả lời clarification (`FLOW-D`) để sinh prompt mới (kèm `{{variables}}` và giải thích thay đổi).
  2. **Edit & Save**: User chỉnh sửa nội dung, hệ thống tự trích xuất danh sách biến `{{var}}`. Khi nhấn Save, server tạo `prompt_versions` mới với `version_number = max + 1` (bất biến) và cập nhật `prompts.current_version_id`.
  3. **Compare**: User chọn 2 `version_number` bất kỳ; UI hiển thị diff nội dung, biến số và `evaluation_score` giữa hai bản.
  4. **Restore**: User chọn một version cũ và nhấn "Restore"; hệ thống **không ghi đè** bản hiện tại mà tạo một `prompt_versions` mới (`version_number = max + 1`, `source_type = 'restored'`) sao chép nội dung từ bản cũ.
- **Alternative / Exception Paths**:
  - *Nội dung không thay đổi so với version hiện tại*: Không tạo version trùng lặp vô nghĩa, thông báo cho user.
  - *Tên biến không hợp lệ*: Highlight cảnh báo trên Editor và chặn lưu nếu sai cú pháp.
- **Data Created / Updated**: Insert `prompt_versions` mới; update `prompts.current_version_id`, `prompts.updated_at`.
- **Authorization Rules**: Chỉ `prompts.user_id === session.user.id` mới được tạo version, xem lịch sử và restore.
- **Events / Audit Trail**: `prompt_generated`, `prompt_version_saved`, `prompt_restored`.
- **Acceptance Criteria**: `AC-E-01` đến `AC-E-04`.

---

## FLOW-F: Execute prompt với provider/model đã chọn; stream kết quả; retry/cancel
- **Liên kết FR**: `FR-PS-008`, `FR-AP-001`, `FR-AP-002`, `FR-AP-004`, `FR-CM-001` | **Release**: MVP/V1.0

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant S as Server (Next.js Route)
    participant Q as Quota & AuthZ
    participant P as AI Provider Adapter
    participant DB as PostgreSQL

    U->>S: POST /api/prompts/:id/execute (versionId, provider, model, variables)
    S->>Q: Verify session, ownership, Zod schema & quota
    alt Invalid / Forbidden / Quota Exceeded
        Q-->>U: 400 / 401 / 403 / 429 NormalizedError
    else Valid
        S->>DB: Insert execution_runs (status='pending', versionId, snapshotId)
        S->>P: Stream request (untrusted variables isolated)
        loop Streaming chunks
            P-->>S: Text delta
            S-->>U: SSE / Stream chunk
        end
        alt User clicks Cancel
            U->>S: Abort request
            S->>DB: Update execution_runs (status='cancelled')
        else Completed
            P-->>S: Final usage & finishReason
            S->>DB: Update execution_runs (status='succeeded', output, tokens, latency)
            S-->>U: Stream complete + run metadata
        end
    end
```

- **Actor & Preconditions**: Authenticated User có `PromptVersion` đã lưu (hoặc tự động lưu bản nháp thành version trước khi chạy để đảm bảo truy xuất nguồn gốc — `BR-004`).
- **Trigger**: User điền giá trị biến `{{}}`, chọn provider/model và nhấn "Execute Prompt" (hoặc nhấn "Cancel" / "Retry").
- **Main Success Path**:
  1. Server kiểm tra session, ownership của `prompt_version_id`, tính tương thích capability của model, và quota (`FLOW-L`).
  2. Server lắp ghép prompt bằng cách thay thế biến an toàn (escape/delimit untrusted values) và tạo `execution_runs` với `status = 'pending'`, gắn `prompt_version_id`, `provider`, `model`, và `context_snapshot_id` (nếu chạy từ workspace).
  3. Adapter gọi AI provider ở chế độ streaming (nếu model hỗ trợ) và đẩy chunk về UI theo thời gian thực.
  4. Khi hoàn tất, server cập nhật `execution_runs`: `status = 'succeeded'`, `output_text`, `input_tokens`, `output_tokens`, `latency_ms`.
- **Alternative / Exception Paths**:
  - *Cancel*: User nhấn Cancel -> client đóng stream (`AbortController`), server cập nhật `execution_runs.status = 'cancelled'`, lưu phần output đã nhận (nếu có) và ghi nhận token đã tiêu thụ nếu provider trả về.
  - *Retry*: Với lỗi tạm thời (`retryable = true`), user nhấn Retry -> tạo một `execution_runs` mới độc lập, giữ nguyên bản ghi lỗi cũ để audit.
  - *Model không hỗ trợ streaming*: Tự động fallback sang non-streaming request và trả toàn bộ response một lần.
- **Data Created / Updated**: Insert `execution_runs` (`pending` -> `succeeded` | `failed` | `cancelled`).
- **Authorization Rules**: `prompt.user_id === session.user.id` và `execution_runs.user_id === session.user.id`.
- **Events / Audit Trail**: `execution_started`, `execution_succeeded` | `execution_failed` | `execution_cancelled` | `execution_retried`.
- **Acceptance Criteria**: `AC-F-01` đến `AC-F-04`.

---

## FLOW-G: Prompt Library: search, filter, tags, archive và export
- **Liên kết FR**: `FR-PS-007`, `FR-PS-009`, `FR-UM-004` | **Release**: MVP/V1.0

- **Actor & Preconditions**: Authenticated User truy cập `/library`.
- **Trigger**: User gõ từ khóa tìm kiếm, chọn filter (`task_type`, `tags`, `archived`), gán/gỡ tag, nhấn Archive/Unarchive, hoặc nhấn Export (`.md` / `.json`).
- **Main Success Path**:
  1. Server truy vấn danh sách `prompts` thuộc `session.user.id`, áp dụng filter `archived_at IS NULL` (mặc định), `task_type`, `tags`, và search theo `title`/`description`/nội dung version hiện tại.
  2. User gắn/sửa `tags` -> validate mảng tag qua Zod và cập nhật `prompts.tags`.
  3. User nhấn **Archive** -> cập nhật `prompts.archived_at = now()` (xóa mềm, bảo toàn toàn bộ `prompt_versions` và `execution_runs`).
  4. User nhấn **Export** -> server tạo nội dung Markdown hoặc JSON sạch (chỉ gồm metadata prompt, version, variables, kết quả chạy gần nhất nếu chọn) và trả file tải xuống.
- **Alternative / Exception Paths**:
  - *Không có kết quả*: Hiển thị empty state thân thiện kèm nút xóa bộ lọc hoặc tạo prompt mới.
  - *Khôi phục từ Archive*: User lọc `Archived` và chọn "Unarchive" (`archived_at = NULL`).
- **Data Created / Updated**: Cập nhật `prompts.tags`, `prompts.archived_at`.
- **Authorization Rules**: Mọi query/action lọc cứng `WHERE user_id = session.user.id`.
- **Events / Audit Trail**: `prompt_archived`, `prompt_unarchived`, `prompt_exported`.
- **Acceptance Criteria**: `AC-G-01` đến `AC-G-03`.

---

## FLOW-H: Tạo project, cập nhật brief, quản lý requirements và decisions
- **Liên kết FR**: `FR-PP-001`, `FR-PP-002`, `FR-PP-004`, `FR-RA-001`, `FR-UM-004` | **Release**: MVP/V1.0

- **Actor & Preconditions**: Authenticated User ở Development Workspace.
- **Trigger**: User tạo Project mới, chỉnh sửa Project Brief, chạy Extract Requirements, hoặc thêm/sửa Requirements & Decisions.
- **Main Success Path**:
  1. User nhập `name` và `brief` -> Server tạo `projects` thuộc `session.user.id`.
  2. User chạy **Extract Requirements** -> Server gọi AI phân tích `brief` (untrusted data), validate JSON qua Zod và hiển thị danh sách yêu cầu đề xuất để user duyệt lưu vào `project_requirements`.
  3. User thêm/sửa/xóa mềm requirement, gắn priority (`Must`/`Should`/`Could`/`Won't`).
  4. User tạo hoặc cập nhật `decision_records` với trạng thái hợp lệ (`Confirmed` | `Assumed` | `Pending` | `Rejected`).
- **Alternative / Exception Paths**:
  - *User tự nhập requirement thủ công*: Lưu trực tiếp vào `project_requirements` không cần gọi AI.
  - *Cập nhật brief sau khi đã có decisions*: Hệ thống đánh dấu ngữ cảnh project đã thay đổi (`FLOW-K`).
- **Data Created / Updated**: Tạo/cập nhật `projects`, `project_requirements`, `decision_records`.
- **Authorization Rules**: Chỉ `projects.user_id === session.user.id` mới có quyền thao tác trên project và các bảng con.
- **Events / Audit Trail**: `project_created`, `brief_updated`, `requirements_extracted`, `decision_status_changed`.
- **Acceptance Criteria**: `AC-H-01` đến `AC-H-03`.

---

## FLOW-I: Generate PRD/technical document và review tài liệu
- **Liên kết FR**: `FR-SG-001`, `FR-SG-002`, `FR-PP-003`, `FR-CM-001` | **Release**: MVP/V1.0 (PRD) & V1.1 (Tech Spec + Document Versioning)

- **Actor & Preconditions**: Authenticated User có Project với Brief, Requirements và Decisions.
- **Trigger**: User nhấn "Generate PRD" (MVP V1.0) hoặc "Generate Technical Spec" (V1.1), sau đó review/chỉnh sửa tài liệu.
- **Main Success Path**:
  1. Server tổng hợp `ProjectContext` hiện tại, phân tách rõ các mục `Confirmed` khỏi `Assumed` và `Pending`.
  2. Server gọi AI sinh tài liệu theo template chuẩn (`PRD` hoặc `Tech Spec`), ràng buộc không tự đổi trạng thái `Assumed`/`Pending` thành `Confirmed` và không bịa API/version ngoài dữ liệu đã cung cấp.
  3. Tài liệu sinh ra được lưu vào `project_documents` (V1.1 có `version_number` tăng dần; V1.0 lưu bản nháp PRD thuộc project để xem/sửa/export Markdown).
  4. User review, chỉnh sửa trực tiếp nội dung Markdown, đánh dấu mục đã kiểm tra hoặc export `.md`.
- **Alternative / Exception Paths**:
  - *Project chưa có requirement nào*: Cảnh báo user chạy `FLOW-H` / `FLOW-C` trước hoặc xác nhận vẫn muốn sinh từ Brief thô.
- **Data Created / Updated**: Tạo/cập nhật `project_documents`.
- **Authorization Rules**: `project.user_id === session.user.id`.
- **Events / Audit Trail**: `document_generated`, `document_reviewed`.
- **Acceptance Criteria**: `AC-I-01`, `AC-I-02`.

---

## FLOW-J: Tạo roadmap/phase, generate phase prompt, execute, review và approve *(V1.1)*
- **Liên kết FR**: `FR-WG-001`, `FR-WG-002`, `FR-WG-003`, `FR-WG-004`, `FR-PS-008` | **Release**: V1.1

```mermaid
flowchart TD
    J1["Generate Roadmap & Dependency Graph"] --> J2["Chọn Phase hợp lệ (Prerequisite đã Approved)"]
    J2 --> J3["Đóng băng ContextSnapshot"]
    J3 --> J4["Generate Phase Prompt"]
    J4 --> J5["Mở trong Prompt Studio -> Execute Prompt (FLOW-F)"]
    J5 --> J6["User Review Output vs DoD"]
    J6 --> J7{"Đạt DoD & Prerequisite?"}
    J7 -->|"Chưa"| J8["Ghi nhận Reject/Feedback -> Lặp lại ở Phase hiện tại"]
    J7 -->|"Đạt"| J9["Approve Phase -> Mở khóa Phase phụ thuộc tiếp theo"]
```

- **Actor & Preconditions**: Authenticated User ở V1.1 có Project đã có PRD/Tech Spec.
- **Trigger**: User nhấn "Generate Roadmap", "Generate Phase Prompt", hoặc "Approve Phase".
- **Main Success Path**:
  1. Server gọi AI sinh danh sách `workflow_phases` kèm `dependencies` và `dod_criteria`; kiểm tra không có chu trình phụ thuộc (DAG validation).
  2. Với phase đang sẵn sàng (mọi prerequisite phase đều `approved`), user nhấn "Generate Phase Prompt" -> server đóng băng `ContextSnapshot` (`FLOW-K`), sinh prompt nhúng ngữ cảnh và lưu thành `Prompt` liên kết với phase.
  3. User thực thi phase prompt qua `FLOW-F` (lưu `execution_runs` gắn với `context_snapshot_id` và `prompt_version_id`).
  4. User đối chiếu kết quả với `dod_criteria` và nhấn **Approve Phase** (có consent rõ ràng). Server kiểm tra lại mọi prerequisite đều `approved` trước khi chuyển trạng thái phase sang `approved`.
- **Alternative / Exception Paths**:
  - *Cố gắng Approve khi prerequisite chưa đạt*: Server chặn với lỗi `PREREQUISITE_NOT_MET` (`409`).
  - *User Reject kết quả phase*: Phase chuyển `changes_requested`, ghi feedback để sinh/chạy lại prompt.
- **Data Created / Updated**: Tạo/cập nhật `workflow_phases`, `context_snapshots`, `prompts`, `prompt_versions`, `execution_runs`.
- **Authorization Rules**: `project.user_id === session.user.id`.
- **Events / Audit Trail**: `roadmap_generated`, `phase_prompt_generated`, `phase_approved`, `phase_rejected`.
- **Acceptance Criteria**: `AC-J-01` đến `AC-J-03`.

---

## FLOW-K: Quản lý context snapshot và xử lý decision change
- **Liên kết FR**: `FR-CM-001`, `FR-CM-002`, `FR-CM-003`, `FR-PP-004` | **Release**: MVP/V1.0 (Project Context) & V1.1 (Immutable Snapshots & Stale Detection)

- **Actor & Preconditions**: Authenticated User có Project đang hoạt động.
- **Trigger**: Hệ thống tạo snapshot trước khi sinh spec/phase prompt, hoặc user thay đổi một `DecisionRecord` / `ProjectRequirement` / `Brief`.
- **Main Success Path**:
  1. **Tạo Snapshot (V1.1)**: Server gom `brief`, `project_requirements` hiện hành và `decision_records` (`Confirmed`/`Assumed`), tạo bản ghi bất biến `context_snapshots` với `created_at` và hash/version.
  2. **Xử lý Decision Change**: Khi user sửa câu trả lời hoặc đổi trạng thái một `DecisionRecord` (ví dụ `Assumed` -> `Confirmed`, hoặc đổi nội dung quyết định):
     - Bản ghi `decision_records` được cập nhật kèm lịch sử thay đổi.
     - Các `project_documents` hoặc `workflow_phases` chưa approve đang dựa trên snapshot cũ được gắn cờ `context_stale = true` để nhắc user rà soát hoặc tạo snapshot mới; **không tự động ghi đè** snapshot cũ hay các `execution_runs` đã chạy trước đó.
- **Alternative / Exception Paths**:
  - *Context vượt quá token limit của model*: Server cảnh báo và áp dụng tóm tắt có kiểm soát (giữ nguyên toàn bộ `Confirmed` decisions, rút gọn mô tả dài).
- **Data Created / Updated**: Insert `context_snapshots` (bất biến); update `decision_records` và cờ `context_stale` trên artifact liên quan.
- **Authorization Rules**: `project.user_id === session.user.id`.
- **Events / Audit Trail**: `context_snapshot_created`, `decision_status_changed`, `context_stale_flagged`.
- **Acceptance Criteria**: `AC-K-01`, `AC-K-02`.

---

## FLOW-L: Usage quota, limit reached và provider error
- **Liên kết FR**: `FR-AP-003`, `FR-AP-004`, `FR-PS-008` | **Release**: MVP/V1.0

- **Actor & Preconditions**: Authenticated User kích hoạt bất kỳ tác vụ nào gọi AI (`FLOW-B`, `C`, `E`, `F`, `H`, `I`, `J`).
- **Trigger**: Request vượt ngưỡng rate limit/quota của user hoặc AI provider trả lỗi.
- **Main Success Path** *(Xử lý có kiểm soát)*:
  1. Trước khi gọi provider, server kiểm tra `usage_quota` (số request/phút và token quota theo ngày/tháng của user).
  2. Nếu sắp chạm ngưỡng (ví dụ >= 80%), trả header/metadata cảnh báo trên UI.
  3. Nếu đã đạt giới hạn (`limit reached`): server từ chối gọi provider, trả HTTP `429 QUOTA_EXCEEDED` kèm thời điểm reset và **giữ nguyên dữ liệu user đang soạn**.
  4. Nếu provider trả lỗi (401/403 từ vendor, 429 vendor rate limit, 500/503, timeout, context length exceeded): Adapter map sang `NormalizedAIError` (`code`, `user_message`, `retryable`), ghi `execution_runs.status = 'failed'` (nếu là Execute Prompt) và không bao giờ lộ API key hay raw vendor stack trace ra client.
- **Alternative / Exception Paths**:
  - *Lỗi `retryable = true`*: UI hiển thị nút "Retry" hoặc gợi ý đổi sang provider khác (ví dụ từ OpenAI sang Anthropic/Gemini).
- **Data Created / Updated**: Ghi `usage_ledger`, cập nhật `execution_runs` (`failed`, `error_code`).
- **Authorization Rules**: User chỉ xem được quota/usage của chính mình; giới hạn quota được enforce tuyệt đối ở server.
- **Events / Audit Trail**: `quota_warning_triggered`, `quota_limit_reached`, `provider_error_normalized`.
- **Acceptance Criteria**: `AC-L-01`, `AC-L-02`.
