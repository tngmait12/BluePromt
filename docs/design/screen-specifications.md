# Screen Specifications (17 Screens) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [information-architecture.md](file:///d:/Project/BluePromt/docs/design/information-architecture.md), [component-inventory.md](file:///d:/Project/BluePromt/docs/design/component-inventory.md)

> **Lưu ý Analytics chung**: Mọi event analytics chỉ gửi `event_name`, `screen_id`, `experience_mode`, `task_type`, `provider`/`model`, `status` — **tuyệt đối không gửi nội dung prompt, brief, email hoặc API keys**.

---

## `SCR-01`: Marketing / Landing (`/`)
- **Goal & Primary Task**: Giới thiệu giá trị Prompt Studio & Development Workspace; điều hướng user tới đăng ký/đăng nhập.
- **Entry / Exit**: Truy cập trực tiếp `/` → `/auth` hoặc `/dashboard` (nếu đã đăng nhập).
- **Layout Regions**: Top Header (Nav + CTA), Hero Section (không dùng mock dashboard giả lập số liệu), 2-Core-Value Showcase, Footer.
- **Components & States**: `HeroCTA`, `FeatureGrid`, `ModePreviewSwitch` (Guided vs Advanced preview).
- **Primary / Secondary Actions**: Primary: `Bắt đầu miễn phí` (`/auth?mode=signup`); Secondary: `Đăng nhập`.
- **States**: Loading (static SSR tức thì), Error (fallback page), Auth-redirect banner nếu đã có session.
- **Responsive**: Desktop 2 cột hero; Tablet/Mobile 1 cột dọc, CTA full-width.
- **A11y**: Heading hierarchy `h1 -> h2`, skip-to-content link, contrast >= 4.5:1.
- **Permission**: Public.
- **Analytics**: `landing_viewed`, `cta_get_started_clicked`.

## `SCR-02`: Sign Up / Sign In (`/auth`)
- **Goal & Primary Task**: Xác thực người dùng qua Supabase Auth.
- **Entry / Exit**: Từ `/`, `/dashboard` (401 redirect) → `/onboarding` (user mới) hoặc `/dashboard`.
- **Layout Regions**: Centered Auth Card (tối giản, không distraction).
- **Components & States**: `AuthTabs` (Sign In | Sign Up), `EmailPasswordForm` (RHF + Zod), `OAuthButtons` (nếu bật), `FormAlert`.
- **Primary / Secondary Actions**: Primary: `Sign In` / `Create Account`; Secondary: Chuyển tab, Forgot Password.
- **States**: Loading (button spinner + disabled inputs), Error (thông báo an toàn không lộ email tồn tại), Success (redirect).
- **Responsive**: Desktop card `max-w-md`; Mobile full-width padding `16px`.
- **A11y**: `aria-invalid`, `aria-describedby` gắn lỗi từng field, focus vào field lỗi đầu tiên.
- **Permission**: Public (redirect nếu đã authenticated).
- **Analytics**: `auth_form_submitted`, `auth_succeeded`, `auth_failed`.

## `SCR-03`: Onboarding / Preferences (`/onboarding`)
- **Goal & Primary Task**: Chọn `Guided Mode` (`general`) hoặc `Advanced Mode` (`technical`) và mặc định ban đầu.
- **Entry / Exit**: Sau đăng ký lần đầu → `/studio` hoặc `/dashboard`.
- **Layout Regions**: Step Progress Header, Mode Selector Cards, Default Provider/Locale Card, Action Footer.
- **Components & States**: `ModeComparisonCards`, `ProviderSelect`, `LocaleSelect`.
- **Primary / Secondary Actions**: Primary: `Lưu & Bắt đầu`; Secondary: `Bỏ qua (dùng mặc định Guided)`.
- **States**: Loading (skeleton), Error (banner + retry), Success (toast `sonner` + redirect).
- **Responsive**: Desktop 2 card ngang; Mobile xếp dọc 1 cột.
- **A11y**: Radio group có `role="radiogroup"`, chọn bằng phím mũi tên.
- **Permission**: Authenticated user.
- **Analytics**: `onboarding_viewed`, `onboarding_completed` (`experience_mode`).

## `SCR-04`: Dashboard (`/dashboard`)
- **Goal & Primary Task**: Điểm xuất phát nhanh tới Prompt Studio, Prompt gần đây, Project đang làm và trạng thái Quota.
- **Entry / Exit**: Sau login / click logo → `/studio`, `/library`, `/projects/:id`, `/executions`.
- **Layout Regions**: Quick Actions Bar, Recent Prompts Grid, Active Projects List, Quota Summary Widget.
- **Components & States**: `QuickActionCard`, `RecentPromptList`, `ActiveProjectList`, `QuotaProgressCard`.
- **Primary / Secondary Actions**: Primary: `Mở Prompt Studio`, `Tạo Project mới`; Secondary: Xem tất cả Library/Projects.
- **States**: Loading (skeleton cards), Empty (hướng dẫn tạo prompt/project đầu tiên), Error (inline retry), Quota Warning (>= 80%).
- **Responsive**: Desktop grid 2–3 cột; Tablet 2 cột; Mobile 1 cột dọc.
- **A11y**: Landmark `<main>`, heading rõ ràng cho từng section.
- **Permission**: Authenticated owner data only.
- **Analytics**: `dashboard_viewed`, `quick_action_clicked`.

## `SCR-05`: Prompt Studio — Input / Analyze / Clarify / Result (`/studio`, `/prompts/:id`)
- **Goal & Primary Task**: Nhập nhu cầu → Phân tích (`missing_information`, `ambiguities`) → Làm rõ (`assumptions`, `clarification`) → Sinh `Final Prompt` → Chạy `Execute Prompt`.
- **Entry / Exit**: Từ Dashboard, Library, hoặc `Open in Prompt Studio` từ Phase Detail → `/prompts/:id/versions`, `/executions/:id`.
- **Layout Regions**:
  - Desktop (Advanced): 3-pane (Left: Input & Task Type; Center: Analysis, Assumptions & Clarification; Right: Final Prompt, Variables & Execution Output).
  - Desktop (Guided): Stepper 4 bước rõ ràng với giải thích từng bước.
- **Components & States**: `TaskTypeSelector`, `RawInputPanel`, `AnalysisIssueList`, `AssumptionBadgeList`, `ClarificationPanel`, `PromptOutputEditor`, `VariableFillForm`, `ModelRunnerBar`, `StreamingOutputViewer`.
- **Primary / Secondary Actions**: Primary: `Analyze`, `Optimize (Generate Prompt)`, `Execute Prompt`, `Save Version`; Secondary: `Cancel Stream`, `Export`, `Compare Versions`.
- **States**: Loading (skeleton analysis), Empty (prompt mẫu gợi ý), Streaming (live cursor + nút Cancel), Error (`NormalizedAIError` banner giữ nguyên draft), Blocked (`429 QUOTA_EXCEEDED` disable Execute).
- **Responsive**: Desktop 3 cột / Stepper; Tablet 2 cột + Drawer cho Analysis; **Mobile chuyển thành 4 Tabs (`Input` | `Analyze & Clarify` | `Prompt` | `Run`) hoặc Step Flow**.
- **A11y**: Live region `aria-live="polite"` thông báo khi stream hoàn tất/lỗi; phím tắt `Ctrl/Cmd+Enter` để Execute khi focus trong form chạy.
- **Permission**: Owner (`prompts.user_id === session.user.id`).
- **Analytics**: `prompt_analyzed`, `prompt_optimized`, `prompt_executed`, `prompt_version_saved`.

## `SCR-06`: Prompt Editor & Version Comparison (`/prompts/:id/versions`)
- **Goal & Primary Task**: Xem lịch sử bất biến `prompt_versions`, so sánh diff giữa 2 versions và Restore thành version mới.
- **Entry / Exit**: Từ Prompt Studio → quay lại `/prompts/:id`.
- **Layout Regions**: Left Version List (`vN` -> `v1`), Main Diff/Viewer Area, Metadata & Evaluation Score Bar.
- **Components & States**: `VersionTimelineList`, `SideBySideDiffViewer` / `UnifiedDiffViewer`, `EvaluationScoreBreakdown`, `RestoreConfirmDialog`.
- **Primary / Secondary Actions**: Primary: `Restore as New Version`; Secondary: `Export Version`.
- **States**: Loading, Empty (chỉ có v1 — disable Compare), Error, Success (tạo `vN+1` thành công).
- **Responsive**: Desktop side-by-side diff; Tablet/Mobile unified diff + Drawer chọn version.
- **A11y**: Focus trap trong `RestoreConfirmDialog`, keyboard navigation trên list version.
- **Permission**: Owner only; không có nút sửa/xóa version cũ (`BR-003`).
- **Analytics**: `version_compared`, `version_restored`.

## `SCR-07`: Prompt Library (`/library`)
- **Goal & Primary Task**: Tìm kiếm, lọc theo `task_type`/`tags`/trạng thái archive, gắn tag, archive và export prompt.
- **Entry / Exit**: Sidebar → `/prompts/:id`, `/studio`.
- **Layout Regions**: Search & Filter Toolbar, Tag Filter Bar, Prompt Table/Cards, Pagination Footer.
- **Components & States**: `SearchInput`, `FilterSelects`, `TagManagerPopover`, `PromptCardRow`, `ExportMenu`.
- **Primary / Secondary Actions**: Primary: `Open in Studio`, `New Prompt`; Secondary: `Archive/Unarchive`, `Export (.md/.json)`.
- **States**: Loading (table skeleton), Empty (chưa có prompt hoặc không khớp filter), Error (retry).
- **Responsive**: Desktop table/grid 3 cột; Tablet 2 cột; Mobile card list 1 cột + Filter Drawer.
- **A11y**: Table semantic `<table>`/`<thead>` hoặc list `role="list"`, nút action có `aria-label` kèm tên prompt.
- **Permission**: Owner only.
- **Analytics**: `library_searched`, `prompt_archived`, `prompt_exported`.

## `SCR-08`: Provider / Model Settings (`/settings/providers`)
- **Goal & Primary Task**: Xem danh mục OpenAI, Anthropic, Gemini models, capabilities và đặt model mặc định cá nhân.
- **Entry / Exit**: Từ `/settings` hoặc Model Picker.
- **Layout Regions**: Provider Filter Tabs, Model Capability Table/Cards, User Default Selection Bar.
- **Components & States**: `ProviderBadge`, `CapabilityBadges` (Streaming, Structured, Context limit), `SetDefaultButton`.
- **Primary / Secondary Actions**: Primary: `Set as Default Model`; Secondary: Lọc theo capability.
- **States**: Loading, Empty (không khớp filter), Success.
- **Responsive**: Desktop table; Mobile stacked cards hiển thị rõ context limit & badges.
- **A11y**: Badge có text/aria-label rõ ràng (không chỉ dùng icon màu).
- **Permission**: Authenticated user (read-only catalog; không hiển thị bất kỳ API key nào).
- **Analytics**: `provider_catalog_viewed`, `default_model_updated`.

## `SCR-09`: Execution Detail / History (`/executions`, `/executions/:id`)
- **Goal & Primary Task**: Tra cứu lịch sử `prompt_executions`, xem chính xác `prompt_version_id`, `provider/model`, `context_snapshot_id`, input variables và output.
- **Entry / Exit**: Từ Sidebar hoặc Prompt Studio → `/prompts/:id`.
- **Layout Regions**: Execution Filter Bar, Execution List, Detail Inspector (Input Snapshot + Output + Usage/Latency).
- **Components & States**: `ExecutionStatusBadge`, `ExecutionMetadataCard`, `SafeMarkdownViewer`, `RetryExecutionButton`.
- **Primary / Secondary Actions**: Primary: `Open Prompt Version`, `Retry Execution`; Secondary: `Copy Output`.
- **States**: Loading, Empty, Failed (hiển thị `NormalizedAIError`), Cancelled (hiển thị partial output đã lưu).
- **Responsive**: Desktop split view (List + Detail); Mobile list view → click mở route `/executions/:id`.
- **A11y**: Focus chuyển vào Detail heading khi chọn item.
- **Permission**: Owner only.
- **Analytics**: `execution_history_viewed`, `execution_retried`.

## `SCR-10`: Project List / Create (`/projects`)
- **Goal & Primary Task**: Xem danh sách project trong Development Workspace và tạo project mới.
- **Entry / Exit**: Sidebar → `/projects/:id`.
- **Layout Regions**: Header + Create Button, Project Cards Grid, Create Project Modal/Drawer.
- **Components & States**: `ProjectCard`, `CreateProjectDialog` (Name + Initial Brief, RHF + Zod).
- **Primary / Secondary Actions**: Primary: `Tạo Project mới`; Secondary: Filter `Active`/`Archived`.
- **States**: Loading, Empty (hướng dẫn tạo project đầu tiên), Error.
- **Responsive**: Desktop grid 3 cột; Tablet 2 cột; Mobile 1 cột + full-screen sheet khi tạo.
- **A11y**: Dialog focus trap, Esc để đóng.
- **Permission**: Owner only.
- **Analytics**: `project_list_viewed`, `project_created`.

## `SCR-11`: Project Overview (`/projects/:id`)
- **Goal & Primary Task**: Tổng quan trạng thái Project, chỉnh sửa Brief, xem tóm tắt Requirements/Decisions/Specs/Phases và điều hướng nhanh.
- **Entry / Exit**: Từ `/projects` → các tab con (`requirements`, `specs`, `decisions`, `roadmap`, `executions`).
- **Layout Regions**: Project Sub-Nav Tabs, Brief Editor Card, Workspace Progress Summary Cards, Stale Context Alert Banner.
- **Components & States**: `ProjectSubNav`, `BriefEditor`, `StaleContextBanner`, `SummaryMetricCards`.
- **Primary / Secondary Actions**: Primary: `Save Brief`, `Analyze Requirements`; Secondary: `Archive Project`.
- **States**: Loading, Error, Stale Context Warning (khi brief/decision vừa đổi).
- **Responsive**: Desktop 2 cột (Brief + Summary); Mobile 1 cột + scrollable sub-nav tabs.
- **A11y**: `aria-current="page"` trên tab active.
- **Permission**: Owner via `projects.user_id`.
- **Analytics**: `project_overview_viewed`, `project_brief_updated`.

## `SCR-12`: Requirements & Clarification (`/projects/:id/requirements`)
- **Goal & Primary Task**: Trích xuất yêu cầu từ Brief, quản lý `project_requirements` và trả lời các câu hỏi `Pending` trong Clarification.
- **Entry / Exit**: Project Sub-Nav → `/projects/:id/decisions`, `/projects/:id/specs`.
- **Layout Regions**: Extract Action Bar, Requirements Table/List (trái), Clarification & Suggestions Panel (phải).
- **Components & States**: `ExtractRequirementsButton`, `RequirementRow` (MoSCoW badge), `ClarificationQuestionCard` (Confirm / Assume / Reject actions).
- **Primary / Secondary Actions**: Primary: `Extract from Brief`, `Answer & Confirm`, `Accept as Assumed`; Secondary: `Add Manual Requirement`, `Reject Suggestion`.
- **States**: Loading (AI extracting), Empty, Error (`INVALID_AI_STRUCTURED_OUTPUT` giữ nguyên brief), Pending count badge.
- **Responsive**: Desktop 2 cột; **Mobile chuyển thành 2 Tabs (`Requirements` | `Clarification`)**.
- **A11y**: Nút Confirm / Assume / Reject phân biệt bằng text rõ ràng, không chỉ màu sắc.
- **Permission**: Owner via `projects`.
- **Analytics**: `requirements_extracted`, `clarification_answered`.

## `SCR-13`: Specifications / Document Viewer & Editor (`/projects/:id/specs`)
- **Goal & Primary Task**: Sinh bản nháp PRD (V1.0) / Technical Spec (V1.1), review phân biệt `Confirmed` vs `Assumed`/`Pending`, chỉnh sửa và export Markdown.
- **Entry / Exit**: Project Sub-Nav → `/projects/:id/roadmap`.
- **Layout Regions**: Document Selector (`PRD` | `Tech Spec`), Version & Context Stale Bar, Split Markdown Editor/Preview.
- **Components & States**: `GenerateSpecButton`, `DocumentVersionSelect`, `SafeMarkdownPreview`, `MarkdownEditor`, `ExportMarkdownButton`.
- **Primary / Secondary Actions**: Primary: `Generate PRD`, `Save New Document Version`; Secondary: `Export .md`.
- **States**: Loading (generating spec), Empty (chưa có PRD), Stale Banner (`context_stale = true` nhắc sinh lại).
- **Responsive**: Desktop split Editor | Preview; **Mobile toggle Tab (`Edit` | `Preview`)**.
- **A11y**: Heading structure trong preview không phá vỡ hierarchy của trang.
- **Permission**: Owner via `projects`.
- **Analytics**: `spec_generated`, `spec_saved`, `spec_exported`.

## `SCR-14`: Decisions Log (`/projects/:id/decisions`)
- **Goal & Primary Task**: Theo dõi và cập nhật các quyết định (`Confirmed`, `Assumed`, `Pending`, `Rejected`) kèm lịch sử `decision_history`.
- **Entry / Exit**: Project Sub-Nav → `/projects/:id/specs`.
- **Layout Regions**: Status Filter Chips, Decisions Table, Decision History Drawer.
- **Components & States**: `DecisionStatusBadge` (4 màu + label chuẩn), `DecisionEditDialog`, `DecisionHistoryTimeline`.
- **Primary / Secondary Actions**: Primary: `Confirm Decision`, `Edit Decision`; Secondary: `View History`.
- **States**: Loading, Empty, Error.
- **Responsive**: Desktop table + side drawer; Mobile stacked cards + bottom sheet history.
- **A11y**: Không dùng màu đơn độc để phân biệt 4 trạng thái (luôn kèm text label).
- **Permission**: Owner via `projects`; hệ thống không bao giờ tự chuyển `Assumed`/`Pending` thành `Confirmed` (`BR-001`).
- **Analytics**: `decisions_viewed`, `decision_updated`.

## `SCR-15`: Roadmap / Phase Board (`/projects/:id/roadmap`) *(V1.1)*
- **Goal & Primary Task**: Sinh roadmap nhiều phase (DAG hợp lệ), quan sát thứ tự phụ thuộc và trạng thái từng phase.
- **Entry / Exit**: Project Sub-Nav → `/projects/:id/phases/:phaseId`.
- **Layout Regions**: Generate Roadmap Bar, Phase Board / Dependency List, Validation Status.
- **Components & States**: `GenerateRoadmapButton`, `PhaseCard` (Order, Goal, Dependency Chips, Approval Badge).
- **Primary / Secondary Actions**: Primary: `Generate Roadmap`, `Open Phase Detail`; Secondary: Reorder/Edit phase.
- **States**: Loading, Empty, Blocked (phase bị chặn bởi prerequisite chưa approved), Error (`INVALID_DEPENDENCY_CYCLE`).
- **Responsive**: Desktop horizontal columns / dependency list; **Mobile vertical ordered list với dependency badges**.
- **A11y**: Thứ tự DOM khớp thứ tự phase logic.
- **Permission**: Owner via `projects`.
- **Analytics**: `roadmap_generated`, `phase_opened`.

## `SCR-16`: Phase Detail / Prompt / Execution / Artifacts / Approval (`/projects/:id/phases/:phaseId`) *(V1.1)*
- **Goal & Primary Task**: Kiểm tra dependencies & DoD, đóng băng `ContextSnapshot`, sinh/chạy Phase Prompt và thực hiện **Human Approval** tường minh.
- **Entry / Exit**: Từ `/projects/:id/roadmap` → `/studio` (`Open in Prompt Studio`).
- **Layout Regions**: Phase Header (Status + Snapshot Badge), Dependencies & DoD Panel, Phase Prompt & Execution Panel, Human Approval Gate Footer.
- **Components & States**: `DependencyStatusList`, `DoDChecklist`, `ContextSnapshotBadge`, `PhasePromptRunner`, `ApprovalGateBar`.
- **Primary / Secondary Actions**: Primary: `Generate Phase Prompt`, `Approve Phase`; Secondary: `Open in Prompt Studio`, `Request Changes`.
- **States**: Blocked (`Approve` disabled + tooltip/banner giải thích prerequisite chưa đạt `BR-002`), Loading, Succeeded, Stale Context Warning.
- **Responsive**: Desktop 2 cột; **Mobile chuyển thành Tabs (`Overview & Deps` | `Prompt & Run` | `Approval`)**.
- **A11y**: Nút `Approve Phase` bị disable có `aria-disabled="true"` + `aria-describedby` nêu rõ prerequisite đang chặn.
- **Permission**: Owner via `projects`.
- **Analytics**: `phase_prompt_generated`, `phase_approved`, `phase_rejected`.

## `SCR-17`: Usage / Settings (`/settings`, `/settings/usage`)
- **Goal & Primary Task**: Quản lý hồ sơ, chuyển đổi `Guided`/`Advanced` mode, xem chi tiết quota và lịch sử tiêu thụ token.
- **Entry / Exit**: Sidebar / Topbar User Menu → `/settings/providers`.
- **Layout Regions**: Settings Sub-Nav (`General` | `Providers` | `Usage & Quota`), Profile & Mode Form, Quota Meters & Usage Table.
- **Components & States**: `ExperienceModeToggle`, `QuotaProgressBar`, `UsageHistoryTable`, `LogoutButton`.
- **Primary / Secondary Actions**: Primary: `Save Settings`, `Log Out`; Secondary: Lọc usage theo ngày.
- **States**: Loading, Quota Warning (>= 80%), Quota Exceeded (`429` banner + `resetAt`), Success.
- **Responsive**: Desktop 2 cột (Nav trái + Content phải); Mobile top tabs + 1 cột.
- **A11y**: Progress bar dùng `role="progressbar"` với `aria-valuenow`/`aria-valuemax`.
- **Permission**: Authenticated user (`user_id === session.user.id`).
- **Analytics**: `settings_updated`, `usage_viewed`.
