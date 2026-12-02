# Component Inventory — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **UI Primitives**: `shadcn/ui` (React 19 + Tailwind v4, dùng `sonner` cho toast).

---

## 1. Primitives (`shadcn/ui` Base)
`Button`, `Input`, `Textarea`, `Select`, `Tabs`, `Dialog`, `Sheet` (cho mobile drawers), `Badge`, `Card`, `Table`, `Alert`, `Tooltip`, `Separator`, `Skeleton`, `Progress`, `Sonner` (toast).

---

## 2. Workspace Composite Components

| Component | Dùng ở Screens | Trạng thái hỗ trợ |
| --- | --- | --- |
| `AppShell` | `SCR-04`..`SCR-17` | Desktop collapsible sidebar, Mobile drawer + bottom quick nav |
| `ModeToggleSwitch` | Topbar, `SCR-03`, `SCR-17` | `general` (Guided) ↔ `technical` (Advanced) |
| `PromptAnalysisPanel` | `SCR-05` | Empty, Loading, Issues grouped by severity (`high`/`medium`/`low`) |
| `ClarificationCard` | `SCR-05`, `SCR-12` | `Pending` (chọn Confirm / Assume / Reject), `Confirmed`, `Assumed`, `Rejected` |
| `VariableFillForm` | `SCR-05`, `SCR-16` | Tự sinh input theo `variables_schema`, highlight thiếu biến bắt buộc |
| `ProviderModelPicker` | `SCR-05`, `SCR-08`, `SCR-16` | Lọc model active, hiển thị capability badges, cảnh báo mismatch |
| `StreamingOutputViewer` | `SCR-05`, `SCR-09`, `SCR-16` | Idle, Streaming (live delta + Cancel), Succeeded, Cancelled (partial), Failed (`NormalizedAIError`) |
| `VersionDiffViewer` | `SCR-06` | Unified & Side-by-side diff, evaluation score delta |
| `SafeMarkdownRenderer` | `SCR-05`, `SCR-09`, `SCR-13` | Sanitize HTML, chặn `javascript:`/`data:` links (`SEC-07`) |
| `DecisionStatusBadge` | `SCR-12`, `SCR-14` | `Confirmed` (emerald), `Assumed` (amber), `Pending` (slate), `Rejected` (rose) — luôn kèm text |
| `DependencyGraphList` | `SCR-15`, `SCR-16` | `Approved` (unlocked), `Blocked` (missing prerequisites), `In Progress` |
| `QuotaBanner` | Topbar, `SCR-04`, `SCR-17` | Normal, Warning (`>= 80%`), Exceeded (`100%` + reset timestamp) |
