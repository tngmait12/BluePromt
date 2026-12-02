# Data Dictionary — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Quy ước chung**:
  - Primary Key mặc định dùng `uuid` (`gen_random_uuid()`), trừ `user_profiles.id` tham chiếu `auth.users(id)` của Supabase Auth.
  - Mọi timestamp dùng `timestamptz NOT NULL DEFAULT now()`.
  - Không có quan hệ vòng (circular FK) giữa bảng cha và bảng version con.

---

## Domain 1: Users / Profiles / Preferences

### `user_profiles`
- **Mục đích**: Lưu hồ sơ người dùng ứng dụng, ánh xạ 1:1 với `auth.users`.
- **Columns**:
  - `id` (`uuid`, PK, FK -> `auth.users.id ON DELETE CASCADE`)
  - `email` (`text`, NOT NULL)
  - `display_name` (`text`, NULL)
  - `experience_mode` (`text`, NOT NULL, DEFAULT `'general'`, CHECK `IN ('general', 'technical')`)
  - `onboarding_completed` (`boolean`, NOT NULL, DEFAULT `false`)
  - `created_at` (`timestamptz`, NOT NULL, DEFAULT `now()`)
  - `updated_at` (`timestamptz`, NOT NULL, DEFAULT `now()`)
- **Indexes**: `PK(id)`, `UNIQUE(email)` (hoặc index tra cứu email).
- **Ownership & RLS**: `id = auth.uid()`.
- **Privacy**: `Confidential (PII)`.

### `user_preferences`
- **Mục đích**: Tùy chọn mặc định cho AI provider, model, ngôn ngữ và định dạng export.
- **Columns**:
  - `user_id` (`uuid`, PK, FK -> `user_profiles.id ON DELETE CASCADE`)
  - `default_provider_slug` (`text`, NULL)
  - `default_model_slug` (`text`, NULL)
  - `default_locale` (`text`, NOT NULL, DEFAULT `'vi'`, CHECK `IN ('vi', 'en')`)
  - `default_export_format` (`text`, NOT NULL, DEFAULT `'markdown'`, CHECK `IN ('markdown', 'json')`)
  - `updated_at` (`timestamptz`, NOT NULL, DEFAULT `now()`)
- **Ownership & RLS**: `user_id = auth.uid()`.

---

## Domain 2: Prompt Sessions, Prompts, Versions, Tags & Templates

### `prompt_templates` *(Catalog)*
- **Mục đích**: Mẫu prompt chuẩn do hệ thống cung cấp (hoặc mẫu cá nhân ở mở rộng).
- **Columns**: `id` (`uuid` PK), `slug` (`text` UNIQUE NOT NULL), `title` (`text` NOT NULL), `task_type` (`text` NOT NULL), `template_content` (`text` NOT NULL), `variables_schema` (`jsonb` NOT NULL DEFAULT `'[]'`), `is_active` (`boolean` NOT NULL DEFAULT `true`), `created_at` (`timestamptz`).
- **Ownership & RLS**: Catalog read-only (`SELECT` cho authenticated users khi `is_active = true`).

### `prompt_sessions`
- **Mục đích**: Phiên làm việc thử nghiệm/tối ưu prompt trong Prompt Studio.
- **Columns**: `id` (`uuid` PK), `user_id` (`uuid` NOT NULL FK -> `user_profiles.id ON DELETE CASCADE`), `title` (`text` NULL), `task_type` (`text` NOT NULL DEFAULT `'general'`), `created_at` (`timestamptz`), `updated_at` (`timestamptz`).
- **Indexes**: `idx_prompt_sessions_user_updated (user_id, updated_at DESC)`.
- **Ownership & RLS**: `user_id = auth.uid()`.

### `prompts`
- **Mục đích**: Thực thể gốc đại diện cho một prompt trong Library.
- **Columns**:
  - `id` (`uuid`, PK)
  - `user_id` (`uuid`, NOT NULL, FK -> `user_profiles.id ON DELETE CASCADE`)
  - `session_id` (`uuid`, NULL, FK -> `prompt_sessions.id ON DELETE SET NULL`)
  - `template_id` (`uuid`, NULL, FK -> `prompt_templates.id ON DELETE SET NULL`)
  - `title` (`text`, NOT NULL)
  - `description` (`text`, NULL)
  - `task_type` (`text`, NOT NULL, DEFAULT `'general'`)
  - `latest_version_number` (`integer`, NOT NULL, DEFAULT `0`, CHECK `>= 0`)
  - `archived_at` (`timestamptz`, NULL)
  - `created_at`, `updated_at` (`timestamptz`, NOT NULL)
- **Indexes**: `idx_prompts_user_active (user_id, updated_at DESC) WHERE archived_at IS NULL`, `idx_prompts_user_task (user_id, task_type)`.
- **Ownership & RLS**: `user_id = auth.uid()`.
- **Privacy**: `Confidential (User Content)`.

### `prompt_versions` *(Immutable)*
- **Mục đích**: Lưu bất biến từng phiên bản nội dung prompt, biến số và kết quả đánh giá.
- **Columns**:
  - `id` (`uuid`, PK)
  - `prompt_id` (`uuid`, NOT NULL, FK -> `prompts.id ON DELETE CASCADE`)
  - `version_number` (`integer`, NOT NULL, CHECK `> 0`)
  - `content` (`text`, NOT NULL)
  - `system_prompt` (`text`, NULL)
  - `variables_schema` (`jsonb`, NOT NULL, DEFAULT `'[]'`)
  - `analysis_result` (`jsonb`, NULL)
  - `evaluation_score` (`numeric(5,2)`, NULL, CHECK `>= 0 AND <= 100`)
  - `source_type` (`text`, NOT NULL, CHECK `IN ('manual', 'generated', 'restored', 'workspace')`)
  - `change_summary` (`text`, NULL)
  - `created_at` (`timestamptz`, NOT NULL)
- **Constraints**: `UNIQUE (prompt_id, version_number)`.
- **Indexes**: `idx_prompt_versions_lookup (prompt_id, version_number DESC)`.
- **Ownership & RLS**: Thông qua `prompts.user_id = auth.uid()`. Cấm `UPDATE` và `DELETE`.

### `tags` & `prompt_tags`
- **`tags`**: `id` (`uuid` PK), `user_id` (`uuid` NOT NULL FK -> `user_profiles.id ON DELETE CASCADE`), `name` (`text` NOT NULL), `created_at` (`timestamptz`). `UNIQUE (user_id, lower(name))`.
- **`prompt_tags`**: `prompt_id` (`uuid` FK -> `prompts.id ON DELETE CASCADE`), `tag_id` (`uuid` FK -> `tags.id ON DELETE CASCADE`), `PK (prompt_id, tag_id)`.
- **Indexes**: `idx_prompt_tags_tag (tag_id, prompt_id)`.

---

## Domain 3: Prompt Executions, Execution Events & Usage Records

### `prompt_executions`
- **Mục đích**: Lưu lịch sử mỗi lần thực thi `PromptVersion` (`FLOW-F`).
- **Columns**:
  - `id` (`uuid`, PK)
  - `user_id` (`uuid`, NOT NULL, FK -> `user_profiles.id ON DELETE CASCADE`)
  - `prompt_version_id` (`uuid`, NOT NULL, FK -> `prompt_versions.id ON DELETE RESTRICT`)
  - `context_snapshot_id` (`uuid`, NULL, FK -> `context_snapshots.id ON DELETE RESTRICT`)
  - `phase_prompt_id` (`uuid`, NULL, FK -> `phase_prompts.id ON DELETE SET NULL`)
  - `ai_model_id` (`uuid`, NOT NULL, FK -> `ai_models.id ON DELETE RESTRICT`)
  - `input_variables` (`jsonb`, NOT NULL, DEFAULT `'{}'`)
  - `output_text` (`text`, NULL)
  - `status` (`text`, NOT NULL, CHECK `IN ('pending', 'succeeded', 'failed', 'cancelled')`)
  - `error_code` (`text`, NULL)
  - `latency_ms` (`integer`, NULL, CHECK `>= 0`)
  - `created_at` (`timestamptz`, NOT NULL)
  - `completed_at` (`timestamptz`, NULL)
- **Check Constraint**: `CHECK (phase_prompt_id IS NULL OR context_snapshot_id IS NOT NULL)`.
- **Indexes**: `idx_executions_user_created (user_id, created_at DESC)`, `idx_executions_version (prompt_version_id, created_at DESC)`.
- **Ownership & RLS**: `user_id = auth.uid()`.

### `execution_events` *(Append-only)*
- **Mục đích**: Ghi lại sự kiện chi tiết của một execution (started, stream_aborted, retried, completed).
- **Columns**: `id` (`uuid` PK), `execution_id` (`uuid` NOT NULL FK -> `prompt_executions.id ON DELETE CASCADE`), `event_type` (`text` NOT NULL), `payload` (`jsonb` NOT NULL DEFAULT `'{}'`), `created_at` (`timestamptz`).
- **Indexes**: `idx_exec_events_exec (execution_id, created_at ASC)`.

### `usage_records` *(Append-only)*
- **Mục đích**: Ghi nhận lượng token và chi phí ước tính cho mỗi lần gọi AI (cả Studio và Workspace).
- **Columns**: `id` (`uuid` PK), `user_id` (`uuid` NOT NULL FK -> `user_profiles.id ON DELETE CASCADE`), `execution_id` (`uuid` NULL FK -> `prompt_executions.id ON DELETE SET NULL`), `ai_model_id` (`uuid` NOT NULL FK -> `ai_models.id`), `operation_type` (`text` NOT NULL), `input_tokens` (`integer` NOT NULL DEFAULT `0` CHECK `>= 0`), `output_tokens` (`integer` NOT NULL DEFAULT `0` CHECK `>= 0`), `created_at` (`timestamptz`).
- **Indexes**: `idx_usage_records_user_date (user_id, created_at DESC)`.

---

## Domain 4: Projects, Requirements, Questions, Answers & Suggestions

### `projects`
- **Mục đích**: Không gian làm việc Development Workspace.
- **Columns**: `id` (`uuid` PK), `user_id` (`uuid` NOT NULL FK -> `user_profiles.id ON DELETE CASCADE`), `name` (`text` NOT NULL), `brief` (`text` NOT NULL DEFAULT `''`), `status` (`text` NOT NULL DEFAULT `'active'`, CHECK `IN ('active', 'archived')`), `created_at`, `updated_at` (`timestamptz`).
- **Indexes**: `idx_projects_user_updated (user_id, updated_at DESC)`.

### `project_requirements`
- **Mục đích**: Danh sách yêu cầu trích xuất hoặc nhập tay trong Project.
- **Columns**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `code` (`text` NOT NULL), `title` (`text` NOT NULL), `description` (`text` NOT NULL), `priority` (`text` NOT NULL CHECK `IN ('must', 'should', 'could', 'wont')`), `status` (`text` NOT NULL DEFAULT `'draft'`), `created_at`, `updated_at` (`timestamptz`).
- **Constraints**: `UNIQUE (project_id, code)`.
- **Indexes**: `idx_proj_req_project (project_id, priority)`.

### `clarification_questions`, `clarification_answers`, `project_suggestions`
- **`clarification_questions`**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `question_text` (`text` NOT NULL), `reason` (`text` NULL), `suggested_options` (`jsonb` NOT NULL DEFAULT `'[]'`), `status` (`text` NOT NULL DEFAULT `'pending'`, CHECK `IN ('pending', 'answered', 'dismissed')`), `created_at` (`timestamptz`).
- **`clarification_answers`**: `id` (`uuid` PK), `question_id` (`uuid` NOT NULL FK -> `clarification_questions.id ON DELETE CASCADE`), `answer_text` (`text` NOT NULL), `resolution_status` (`text` NOT NULL CHECK `IN ('Confirmed', 'Assumed', 'Rejected')`), `created_at` (`timestamptz`).
- **`project_suggestions`**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `category` (`text` NOT NULL), `content` (`text` NOT NULL), `status` (`text` NOT NULL DEFAULT `'pending'`, CHECK `IN ('pending', 'accepted', 'rejected')`), `created_at` (`timestamptz`).

---

## Domain 5: Project Decisions & Decision History

### `project_decisions`
- **Mục đích**: Decision Log hiện hành của Project (`Confirmed`, `Assumed`, `Pending`, `Rejected`).
- **Columns**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `code` (`text` NOT NULL), `topic` (`text` NOT NULL), `decision_text` (`text` NOT NULL), `status` (`text` NOT NULL CHECK `IN ('Confirmed', 'Assumed', 'Pending', 'Rejected')`), `rationale` (`text` NULL), `impact` (`text` NULL), `created_at`, `updated_at` (`timestamptz`).
- **Constraints**: `UNIQUE (project_id, code)`.

### `decision_history` *(Append-only)*
- **Mục đích**: Bảo toàn mọi lần chuyển trạng thái hoặc sửa nội dung của `project_decisions`.
- **Columns**: `id` (`uuid` PK), `decision_id` (`uuid` NOT NULL FK -> `project_decisions.id ON DELETE CASCADE`), `previous_status` (`text` NULL), `new_status` (`text` NOT NULL), `previous_text` (`text` NULL), `new_text` (`text` NOT NULL), `changed_by_user_id` (`uuid` NOT NULL FK -> `user_profiles.id`), `change_reason` (`text` NULL), `created_at` (`timestamptz`).
- **Indexes**: `idx_decision_history_lookup (decision_id, created_at DESC)`.

---

## Domain 6: Project Documents & Document Versions

### `project_documents`
- **Mục đích**: Tài liệu PRD, Tech Spec, Roadmap thuộc Project.
- **Columns**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `doc_type` (`text` NOT NULL CHECK `IN ('prd', 'tech_spec', 'roadmap')`), `title` (`text` NOT NULL), `latest_version_number` (`integer` NOT NULL DEFAULT `0`), `context_stale` (`boolean` NOT NULL DEFAULT `false`), `created_at`, `updated_at` (`timestamptz`).

### `document_versions` *(Immutable)*
- **Mục đích**: Phiên bản bất biến của nội dung tài liệu.
- **Columns**: `id` (`uuid` PK), `document_id` (`uuid` NOT NULL FK -> `project_documents.id ON DELETE CASCADE`), `version_number` (`integer` NOT NULL CHECK `> 0`), `content_md` (`text` NOT NULL), `context_snapshot_id` (`uuid` NULL FK -> `context_snapshots.id ON DELETE RESTRICT`), `review_status` (`text` NOT NULL DEFAULT `'draft'`, CHECK `IN ('draft', 'reviewed', 'approved')`), `created_at` (`timestamptz`).
- **Constraints**: `UNIQUE (document_id, version_number)`.

---

## Domain 7: Workflow Templates, Phases, Dependencies, Prompts & Approvals *(V1.1)*

- **`workflow_templates`** *(Catalog)*: `id` (`uuid` PK), `slug` (`text` UNIQUE NOT NULL), `name` (`text` NOT NULL), `default_phases_schema` (`jsonb` NOT NULL), `is_active` (`boolean` NOT NULL DEFAULT `true`).
- **`project_phases`**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `template_id` (`uuid` NULL FK -> `workflow_templates.id`), `phase_order` (`integer` NOT NULL), `title` (`text` NOT NULL), `goal` (`text` NOT NULL), `dod_criteria` (`jsonb` NOT NULL DEFAULT `'[]'`), `approval_status` (`text` NOT NULL DEFAULT `'pending'`, CHECK `IN ('pending', 'in_progress', 'changes_requested', 'approved')`), `context_stale` (`boolean` NOT NULL DEFAULT `false`), `created_at`, `updated_at` (`timestamptz`). `UNIQUE (project_id, phase_order)`.
- **`phase_dependencies`**: `phase_id` (`uuid` FK -> `project_phases.id ON DELETE CASCADE`), `depends_on_phase_id` (`uuid` FK -> `project_phases.id ON DELETE CASCADE`), `PK (phase_id, depends_on_phase_id)`, `CHECK (phase_id <> depends_on_phase_id)`.
- **`phase_prompts`**: `id` (`uuid` PK), `phase_id` (`uuid` NOT NULL FK -> `project_phases.id ON DELETE CASCADE`), `prompt_version_id` (`uuid` NOT NULL FK -> `prompt_versions.id ON DELETE RESTRICT`), `context_snapshot_id` (`uuid` NOT NULL FK -> `context_snapshots.id ON DELETE RESTRICT`), `created_at` (`timestamptz`).
- **`phase_approvals`** *(Append-only)*: `id` (`uuid` PK), `phase_id` (`uuid` NOT NULL FK -> `project_phases.id ON DELETE CASCADE`), `approved_by_user_id` (`uuid` NOT NULL FK -> `user_profiles.id`), `decision` (`text` NOT NULL CHECK `IN ('approved', 'rejected')`), `notes` (`text` NULL), `created_at` (`timestamptz`).

---

## Domain 8: Context Items, Snapshots & Dependencies

- **`context_items`**: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `item_type` (`text` NOT NULL), `title` (`text` NOT NULL), `content` (`text` NOT NULL), `is_active` (`boolean` NOT NULL DEFAULT `true`), `created_at`, `updated_at` (`timestamptz`).
- **`context_snapshots`** *(Immutable)*: `id` (`uuid` PK), `project_id` (`uuid` NOT NULL FK -> `projects.id ON DELETE CASCADE`), `label` (`text` NOT NULL), `summary_payload` (`jsonb` NOT NULL), `content_hash` (`text` NOT NULL), `created_at` (`timestamptz`). `Indexes`: `idx_snapshots_project (project_id, created_at DESC)`.
- **`context_dependencies`**: `snapshot_id` (`uuid` NOT NULL FK -> `context_snapshots.id ON DELETE CASCADE`), `context_item_id` (`uuid` NULL FK -> `context_items.id ON DELETE SET NULL`), `decision_id` (`uuid` NULL FK -> `project_decisions.id ON DELETE SET NULL`), `id` (`uuid` PK).

---

## Domain 9: AI Providers, Models, Capabilities, Task Configs & Request Logs

- **`ai_providers`** *(Catalog — NO SECRETS)*: `id` (`uuid` PK), `slug` (`text` UNIQUE NOT NULL, ví dụ `'openai'`, `'anthropic'`, `'google'`), `display_name` (`text` NOT NULL), `secret_env_var_name` (`text` NOT NULL), `is_enabled` (`boolean` NOT NULL DEFAULT `true`).
- **`ai_models`** *(Catalog)*: `id` (`uuid` PK), `provider_id` (`uuid` NOT NULL FK -> `ai_providers.id`), `model_slug` (`text` NOT NULL), `display_name` (`text` NOT NULL), `max_context_tokens` (`integer` NOT NULL CHECK `> 0`), `is_enabled` (`boolean` NOT NULL DEFAULT `true`), `UNIQUE (provider_id, model_slug)`.
- **`ai_model_capabilities`** *(Catalog)*: `model_id` (`uuid` PK FK -> `ai_models.id ON DELETE CASCADE`), `supports_streaming` (`boolean` NOT NULL DEFAULT `true`), `supports_structured_output` (`boolean` NOT NULL DEFAULT `true`), `supports_reasoning` (`boolean` NOT NULL DEFAULT `false`).
- **`ai_task_configs`** *(Catalog)*: `id` (`uuid` PK), `task_type` (`text` UNIQUE NOT NULL), `recommended_model_id` (`uuid` NOT NULL FK -> `ai_models.id`), `default_temperature` (`numeric(3,2)` NOT NULL DEFAULT `0.30`), `max_output_tokens` (`integer` NOT NULL DEFAULT `2048`).
- **`provider_request_logs`** *(Operational — NO SECRETS)*: `id` (`uuid` PK), `user_id` (`uuid` NOT NULL FK -> `user_profiles.id`), `execution_id` (`uuid` NULL FK -> `prompt_executions.id ON DELETE SET NULL`), `provider_slug` (`text` NOT NULL), `model_slug` (`text` NOT NULL), `http_status` (`integer` NULL), `normalized_error_code` (`text` NULL), `latency_ms` (`integer` NOT NULL), `created_at` (`timestamptz`).

---

## Domain 10: Usage Quotas & Quota Events

- **`usage_quotas`**: `user_id` (`uuid` PK FK -> `user_profiles.id ON DELETE CASCADE`), `daily_request_limit` (`integer` NOT NULL DEFAULT `100`), `daily_requests_used` (`integer` NOT NULL DEFAULT `0`), `monthly_token_limit` (`integer` NOT NULL DEFAULT `500000`), `monthly_tokens_used` (`integer` NOT NULL DEFAULT `0`), `reset_at` (`timestamptz` NOT NULL), `updated_at` (`timestamptz` NOT NULL).
- **`quota_events`** *(Append-only)*: `id` (`uuid` PK), `user_id` (`uuid` NOT NULL FK -> `user_profiles.id ON DELETE CASCADE`), `event_type` (`text` NOT NULL CHECK `IN ('warning_80', 'limit_reached', 'quota_reset')`), `metadata` (`jsonb` NOT NULL DEFAULT `'{}'`), `created_at` (`timestamptz`).
