# UI User Journeys & Wireframes — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [information-architecture.md](file:///d:/Project/BluePromt/docs/design/information-architecture.md), [screen-specifications.md](file:///d:/Project/BluePromt/docs/design/screen-specifications.md)

---

## 1. Text Wireframe: Prompt Studio (Desktop Advanced Mode)

Mục tiêu: Hiển thị đồng thời và rõ ràng **Input**, **Analysis**, **Assumptions/Clarification**, và **Final Prompt + Execution** mà không biến thành khung chat đơn điệu.

```text
+---------------------------------------------------------------------------------------------------+
| [PromptForge]  Studio > Untitled Prompt    [Mode: Guided | (Advanced)]   [Quota: 84/100]  [User]  |
+------------------+----------------------------------------+---------------------------------------+
|  LEFT PANE (32%) |  CENTER PANE (36%)                     |  RIGHT PANE (32%)                     |
|  Input & Context |  Analysis, Assumptions & Clarification |  Final Prompt & Execution             |
|------------------|----------------------------------------|---------------------------------------|
| Task Type: [v]   | [Tab: Analysis] [Tab: Clarify (2)]     | Final Prompt (v2)   [Compare] [Save]  |
| Raw Input / Idea |----------------------------------------|---------------------------------------|
| +--------------+ | Clarity Score: 72/100                  | System Prompt (collapsible)           |
| | ...          | |                                        | +-----------------------------------+ |
| +--------------+ | Issues & Missing Info:                 | | Role: ...                         | |
|                  |  [!] High: Missing output format       | | Constraints: ...                  | |
| [Analyze]        |  [~] Med: Audience unspecified         | | {{topic}} {{tone}}                | |
| [Optimize]       |                                        | +-----------------------------------+ |
|                  | Assumptions & Pending Decisions:       | Variables:                            |
|                  |  - [Assumed] Tone: Professional        |  topic: [_________________________]   |
|                  |  - [Pending] Max word count? [Answer]  |  Provider: [OpenAI v] Model: [gpt-4o] |
|                  |                                        |  [Execute Prompt]  [Cancel]  [Export] |
|                  |                                        |---------------------------------------|
|                  |                                        | Execution Output (Streamed SSE):      |
|                  |                                        | ... (Tokens: 420 | 1.3s)              |
+------------------+----------------------------------------+---------------------------------------+
```

*Lưu ý Mobile*: 3 cột trên chuyển thành **4 Tabs** (`Input` | `Analyze & Clarify` | `Prompt` | `Run & Output`) hoặc **Step Flow** ở Guided Mode; tuyệt đối không ép 3 cột cạnh nhau trên màn hình nhỏ.

---

## 2. Text Wireframe: Project Workspace — Phase Detail *(V1.1)*

```text
+---------------------------------------------------------------------------------------------------+
| Projects > BlueCRM > Roadmap > Phase 2: Core Domain                                               |
| [Overview] [Requirements] [Specs] [Decisions] [*Roadmap*] [Executions]                            |
+---------------------------------------------------------------------------------------------------+
| Status: [In Progress]   Context Snapshot: [snap_04 (Valid)]   Approval: [Pending Human Review]    |
+---------------------------------------------------+-----------------------------------------------+
| Dependencies & Prerequisites                      | Phase Prompt & Execution                      |
|  [OK] Phase 1: Foundation (Approved)              |  Generated Prompt:                            |
|  [ ]  Phase 3: UI Integration (Blocked by Ph.2)   |  +-----------------------------------------+  |
|                                                   |  | Goal + Snapshot Context + DoD ...       |  |
| Definition of Done (DoD) Checklist:               |  +-----------------------------------------+  |
|  [x] Domain entities defined                      |  [Open in Prompt Studio]  [Execute Here]      |
|  [ ] Validation rules verified                    |                                               |
|                                                   | Latest Execution Result:                      |
| Approval Gate (Human Consent Required):           |  Status: Succeeded (claude-sonnet-5-5)        |
|  Notes: [____________________________________]    |  Output preview...                            |
|  [Request Changes]   [Approve Phase]              |                                               |
+---------------------------------------------------+-----------------------------------------------+
```

---

## 3. Luồng tương tác chính (UI Journeys)

1. **Prompt Studio Journey (`SCR-05` → `SCR-06` → `SCR-09`)**:
   - User nhập yêu cầu → bấm **Analyze** xem missing info/ambiguity → trả lời clarification (gắn `Confirmed`/`Assumed`) → bấm **Optimize** sinh Final Prompt → chỉnh sửa & **Save Version** → điền biến `{{}}` và **Execute Prompt** (SSE stream) → xem/so sánh hoặc **Export**.
2. **Workspace Journey (`SCR-10` → `SCR-11` → `SCR-12` → `SCR-14` → `SCR-13` → `SCR-15` → `SCR-16`)**:
   - Tạo Project + Brief → sang **Requirements & Clarification** trích xuất yêu cầu và trả lời câu hỏi → kiểm tra **Decisions Log** (`Confirmed` vs `Assumed`) → sinh và review **PRD/Tech Spec** → *(V1.1)* tạo **Roadmap**, vào **Phase Detail** kiểm tra dependencies, chạy **Phase Prompt** và thực hiện **Approve Phase** tường minh.
