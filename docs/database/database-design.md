# Database Design — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Hệ quản trị CSDL**: PostgreSQL (Supabase Managed) + Drizzle ORM
- **Tham chiếu**:
  - [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md)
  - [system-architecture.md](file:///d:/Project/BluePromt/docs/architecture/system-architecture.md)
  - [compatibility-matrix.md](file:///d:/Project/BluePromt/docs/architecture/compatibility-matrix.md)

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Thiết kế lược đồ cơ sở dữ liệu quan hệ chuẩn hóa cho toàn bộ 10 domain của **PromptForge**, đảm bảo tính toàn vẹn lịch sử (immutability), cô lập dữ liệu theo quyền sở hữu (server-side authorization + PostgreSQL RLS), hiệu năng truy vấn và không chứa bí mật (secrets) plaintext.

### Phạm vi
Bao phủ đầy đủ 10 domain cho MVP/V1.0 và V1.1 (có đánh dấu rõ bảng nào triển khai từ V1.0 và bảng nào kích hoạt ở V1.1). Chưa tạo file migration code trong bước thiết kế này.

---

## 2. Phân nhóm Domain & Danh sách Bảng

| # | Domain | Các bảng thuộc domain | Release chính |
| --- | --- | --- | --- |
| 1 | **Users / Profiles / Preferences** | `user_profiles`, `user_preferences` | MVP/V1.0 |
| 2 | **Prompt Studio & Library** | `prompt_sessions`, `prompts`, `prompt_versions`, `tags`, `prompt_tags`, `prompt_templates` | MVP/V1.0 |
| 3 | **Executions & Usage** | `prompt_executions`, `execution_events`, `usage_records` | MVP/V1.0 |
| 4 | **Projects, Requirements & Clarification** | `projects`, `project_requirements`, `clarification_questions`, `clarification_answers`, `project_suggestions` | MVP/V1.0 |
| 5 | **Decisions & History** | `project_decisions`, `decision_history` | MVP/V1.0 |
| 6 | **Documents & Versions** | `project_documents`, `document_versions` | MVP/V1.0 (PRD) & V1.1 (Versioning) |
| 7 | **Workflows, Phases & Approvals** | `workflow_templates`, `project_phases`, `phase_dependencies`, `phase_prompts`, `phase_approvals` | V1.1 |
| 8 | **Context & Snapshots** | `context_items`, `context_snapshots`, `context_dependencies` | MVP/V1.0 (`context_items`) & V1.1 (`snapshots`, `dependencies`) |
| 9 | **AI Catalog & Request Logs** | `ai_providers`, `ai_models`, `ai_model_capabilities`, `ai_task_configs`, `provider_request_logs` | MVP/V1.0 |
| 10 | **Quotas & Quota Events** | `usage_quotas`, `quota_events` | MVP/V1.0 |

---

## 3. Quy tắc Thiết kế & Data Integrity cốt lõi

### 3.1 Không tạo quan hệ vòng (No Circular Foreign Keys)
- Trong thiết kế phổ thông, `prompts.current_version_id -> prompt_versions.id` và `prompt_versions.prompt_id -> prompts.id` tạo thành **vòng phụ thuộc FK** gây khó khăn khi insert/delete/migrate.
- **Giải pháp**: `prompts` lưu `latest_version_number` (integer) và `project_documents` lưu `latest_version_number` (integer); không đặt FK trỏ ngược về bảng con. Phiên bản mới nhất được truy vấn trực tiếp qua index `(prompt_id, version_number DESC)` hoặc `(document_id, version_number DESC)`.

### 3.2 Tính bất biến (Immutability) của Dữ liệu Lịch sử
Các bảng sau là **append-only / immutable** (không cho phép `UPDATE` nội dung cốt lõi hay `DELETE` bởi user):
- `prompt_versions`: Mọi chỉnh sửa hoặc Restore phải `INSERT` dòng mới với `version_number` tăng dần.
- `prompt_executions` (trừ chuyển trạng thái `pending` → `succeeded`/`failed`/`cancelled` do server cập nhật một lần khi kết thúc) và `execution_events`: Bảo toàn lịch sử chạy.
- `decision_history`: Mọi thay đổi trên `project_decisions` đều chèn thêm bản ghi lịch sử mới, không ghi đè quá khứ.
- `document_versions`: Mỗi lần sinh hoặc lưu bản chỉnh sửa tạo version mới.
- `context_snapshots`: Ảnh chụp ngữ cảnh bất biến tại mốc thời gian.
- `phase_approvals`, `usage_records`, `provider_request_logs`, `quota_events`: Nhật ký kiểm toán/sử dụng bất biến.

### 3.3 Toàn vẹn Tham chiếu Execution & Context
- `prompt_executions` **bắt buộc** có `prompt_version_id NOT NULL`, `ai_model_id NOT NULL` (hoặc `provider_slug` + `model_slug`).
- Nếu execution gắn với `phase_prompt_id` (ngữ cảnh Development Workspace V1.1), ràng buộc `CHECK` yêu cầu `context_snapshot_id IS NOT NULL` để đảm bảo truy xuất nguồn gốc đầy đủ.

### 3.4 Chống Self-Dependency và Cycle trong Phase Dependencies
- `phase_dependencies` có `CHECK (phase_id <> depends_on_phase_id)` chống tự phụ thuộc.
- Yêu cầu `phase_id` và `depends_on_phase_id` phải thuộc cùng một `project_id` (đảm bảo bằng composite FK hoặc trigger kiểm tra cross-project).
- Chống chu trình (DAG) được kiểm tra ở Domain layer trước khi lưu và có thể gia cố bằng trigger đệ quy (`WITH RECURSIVE`) trên PostgreSQL.

### 3.5 Phân tách Catalog Hệ thống vs Dữ liệu Người dùng
- **Catalog / System Config** (`ai_providers`, `ai_models`, `ai_model_capabilities`, `ai_task_configs`, `workflow_templates`, `prompt_templates` hệ thống): User chỉ có quyền `SELECT` (với bản ghi active); chỉ `service_role` / migration mới được thay đổi.
- **User / Usage Data** (`usage_records`, `provider_request_logs`, `usage_quotas`, `quota_events`): Gắn chặt `user_id`, tách biệt hoàn toàn khỏi cấu hình catalog.

### 3.6 Bảo mật Secrets & Phân loại Quyền riêng tư (Privacy Classification)
- **Không lưu API key plaintext** trong `ai_providers` hoặc bất kỳ bảng nào. `ai_providers` chỉ lưu `secret_env_var_name` (tên biến môi trường ở server, ví dụ `OPENAI_API_KEY`).
- **Phân loại dữ liệu**:
  - `Confidential (User Content)`: `prompts`, `prompt_versions`, `prompt_executions.output_text`, `projects.brief`, `project_documents`, `clarification_*`.
  - `Internal / Operational`: `provider_request_logs` (chỉ lưu metadata: `request_id`, `status_code`, `latency_ms`, `error_code` — **không lưu raw API headers/keys**), `usage_records`, `quota_events`.
  - `Public / Catalog`: `ai_providers`, `ai_models`, `ai_model_capabilities`, `workflow_templates`.
- **Retention**: Dữ liệu user được xóa mềm (`deleted_at` / `archived_at`) khi user yêu cầu xóa/archive; `provider_request_logs` có thể áp dụng chính sách dọn dẹp định kỳ (ví dụ 90 ngày — `Assumed`) để tối ưu dung lượng.
