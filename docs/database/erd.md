# Entity Relationship Diagram (ERD) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [database-design.md](file:///d:/Project/BluePromt/docs/database/database-design.md), [data-dictionary.md](file:///d:/Project/BluePromt/docs/database/data-dictionary.md)

Để đảm bảo sơ đồ rõ ràng và bao phủ đầy đủ tất cả các bảng trong 10 domain, ERD được trình bày theo 3 cụm liên kết trực tiếp qua `user_profiles`, `prompt_versions`, `projects`, `context_snapshots` và `ai_models`.

---

## 1. Cụm Identity, Prompt Studio, Executions & AI Catalog

```mermaid
erDiagram
    user_profiles ||--|| user_preferences : has
    user_profiles ||--o{ prompt_sessions : owns
    user_profiles ||--o{ prompts : owns
    user_profiles ||--o{ tags : owns
    user_profiles ||--o{ prompt_executions : runs
    user_profiles ||--o{ usage_records : incurs
    user_profiles ||--o{ usage_quotas : has
    user_profiles ||--o{ quota_events : triggers

    prompt_templates ||--o{ prompts : inspires
    prompt_sessions ||--o{ prompts : groups
    prompts ||--o{ prompt_versions : has_immutable
    prompts ||--o{ prompt_tags : tagged_with
    tags ||--o{ prompt_tags : applied_to

    prompt_versions ||--o{ prompt_executions : executed_as
    prompt_executions ||--o{ execution_events : emits
    prompt_executions ||--o| usage_records : bills
    prompt_executions ||--o{ provider_request_logs : logs

    ai_providers ||--o{ ai_models : provides
    ai_models ||--o{ ai_model_capabilities : has
    ai_models ||--o{ prompt_executions : runs_on
    ai_models ||--o{ ai_task_configs : default_for
```

---

## 2. Cụm Development Workspace (Projects, Requirements, Decisions & Documents)

```mermaid
erDiagram
    user_profiles ||--o{ projects : owns
    projects ||--o{ project_requirements : contains
    projects ||--o{ clarification_questions : raises
    clarification_questions ||--o{ clarification_answers : receives
    projects ||--o{ project_suggestions : generates
    projects ||--o{ project_decisions : tracks
    project_decisions ||--o{ decision_history : audits
    projects ||--o{ project_documents : contains
    project_documents ||--o{ document_versions : has_immutable
```

---

## 3. Cụm Context Manager & Workflow Generator (V1.1)

```mermaid
erDiagram
    projects ||--o{ context_items : holds
    projects ||--o{ context_snapshots : freezes
    context_snapshots ||--o{ context_dependencies : links
    context_items ||--o{ context_dependencies : included_in

    workflow_templates ||--o{ project_phases : seeds
    projects ||--o{ project_phases : has
    project_phases ||--o{ phase_dependencies : depends_on
    project_phases ||--o{ phase_prompts : generates
    context_snapshots ||--o{ phase_prompts : grounds
    prompt_versions ||--o{ phase_prompts : links
    project_phases ||--o{ phase_approvals : reviewed_by

    context_snapshots ||--o{ prompt_executions : contextualizes
    phase_prompts ||--o{ prompt_executions : executes
```
