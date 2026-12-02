# RLS Policy Matrix & Ownership Paths — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Nguyên tắc**: Server-side authorization kiểm tra `session.user.id` là tuyến phòng thủ chính; PostgreSQL Row Level Security (RLS) là tuyến phòng thủ chiều sâu bắt buộc trên **100% các bảng** trong schema `public`.

---

## 1. Chiến lược Ngăn truy cập chéo User & chéo Project

1. **Direct Ownership (`user_id = auth.uid()`)**: Áp dụng cho bảng cấp cao nhất (`user_profiles`, `user_preferences`, `prompts`, `prompt_sessions`, `tags`, `prompt_executions`, `projects`, `usage_quotas`, `usage_records`, `quota_events`).
2. **Parent-Chain Ownership (`EXISTS (SELECT 1 FROM parent WHERE ...)`)**: Áp dụng cho các bảng con (`prompt_versions`, `prompt_tags`, `execution_events`, `project_requirements`, `clarification_*`, `project_decisions`, `decision_history`, `project_documents`, `document_versions`, `project_phases`, `phase_*`, `context_*`).
3. **Cross-Project FK Guard**: Với bảng liên kết 2 thực thể (như `prompt_tags` hoặc `phase_dependencies`), policy `INSERT`/`UPDATE` kiểm tra **cả hai đầu** đều thuộc về cùng một `user_id = auth.uid()` (và với `phase_dependencies`, cả `phase_id` và `depends_on_phase_id` phải thuộc cùng một `project_id`).
4. **Immutable Table Enforcement**: Với bảng bất biến, RLS từ chối hoàn toàn `UPDATE` và `DELETE` cho role `authenticated` (kể cả chính chủ sở hữu).

---

## 2. Policy Matrix theo User / Resource / Action

| Table | Ownership Path | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| --- | --- | --- | --- | --- | --- |
| `user_profiles` | `id = auth.uid()` | Owner only | Owner only (hoặc trigger signup) | Owner only | Denied (chỉ qua Auth deletion) |
| `user_preferences` | `user_id = auth.uid()` | Owner only | Owner only | Owner only | Denied |
| `prompt_sessions` | `user_id = auth.uid()` | Owner only | Owner (`user_id = auth.uid()`) | Owner only | Owner only |
| `prompts` | `user_id = auth.uid()` | Owner only | Owner (`user_id = auth.uid()`) | Owner only (metadata/archive) | Denied (dùng `archived_at`) |
| `prompt_versions` | `prompts.user_id = auth.uid()` | Owner via `prompts` | Owner via `prompts` | **Denied (Immutable)** | **Denied (Immutable)** |
| `tags` | `user_id = auth.uid()` | Owner only | Owner only | Owner only | Owner only |
| `prompt_tags` | `prompts` + `tags` cùng thuộc `auth.uid()` | Owner via `prompts` | Owner cả 2 đầu | Denied | Owner via `prompts` |
| `prompt_executions` | `user_id = auth.uid()` | Owner only | Owner (`user_id = auth.uid()`) | Server-controlled / hạn chế | **Denied (Immutable)** |
| `execution_events` | `prompt_executions.user_id = auth.uid()` | Owner via execution | Server / Owner via execution | **Denied** | **Denied** |
| `usage_records` | `user_id = auth.uid()` | Owner only | Server (`service_role`) | **Denied** | **Denied** |
| `projects` | `user_id = auth.uid()` | Owner only | Owner (`user_id = auth.uid()`) | Owner only | Denied (dùng `status='archived'`) |
| `project_requirements` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Owner via `projects` |
| `clarification_questions` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Denied |
| `clarification_answers` | `questions -> projects.user_id = auth.uid()` | Owner via chain | Owner via chain | **Denied (Append-only)** | **Denied** |
| `project_suggestions` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Denied |
| `project_decisions` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Denied |
| `decision_history` | `decisions -> projects.user_id = auth.uid()` | Owner via chain | Owner / Server via chain | **Denied (Append-only)** | **Denied** |
| `project_documents` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Denied |
| `document_versions` | `documents -> projects.user_id = auth.uid()` | Owner via chain | Owner via chain | **Denied (Immutable)** | **Denied** |
| `project_phases` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Owner via `projects` |
| `phase_dependencies` | 2 `phases` cùng `project_id` & `user_id = auth.uid()` | Owner via `phases` | Owner & same `project_id` | Denied | Owner via `phases` |
| `phase_prompts` | `phases -> projects.user_id = auth.uid()` | Owner via chain | Owner via chain | **Denied (Immutable)** | **Denied** |
| `phase_approvals` | `phases -> projects.user_id = auth.uid()` | Owner via chain | Owner via chain | **Denied (Append-only)** | **Denied** |
| `context_items` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | Owner via `projects` | Owner via `projects` |
| `context_snapshots` | `projects.user_id = auth.uid()` | Owner via `projects` | Owner via `projects` | **Denied (Immutable)** | **Denied** |
| `context_dependencies` | `snapshots -> projects.user_id = auth.uid()` | Owner via chain | Owner via chain | **Denied** | **Denied** |
| `usage_quotas` | `user_id = auth.uid()` | Owner only | Server (`service_role`) | Server (`service_role`) | Denied |
| `quota_events` | `user_id = auth.uid()` | Owner only | Server (`service_role`) | **Denied** | **Denied** |
| `provider_request_logs` | `user_id = auth.uid()` | Owner (hoặc Admin/Server) | Server (`service_role`) | **Denied** | **Denied** |
| **Catalog Tables** (`ai_providers`, `ai_models`, `ai_model_capabilities`, `ai_task_configs`, `prompt_templates`, `workflow_templates`) | System-owned | Authenticated (`is_active/is_enabled = true`) | **Denied** (chỉ `service_role`/migrations) | **Denied** | **Denied** |
