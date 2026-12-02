# Sprint Plan (Sprint 1–7) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Giả định Capacity (`Assumed`)**: Không ước lượng ngày lịch cố định; giả định tốc độ tham chiếu ~`18–25` story points/sprint cho 1–2 full-stack/AI engineers làm việc tập trung.

---

## 1. Vertical Slice Sớm (Early Running Product)

- **Mục tiêu Vertical Slice (Hoàn thành cuối Sprint 3)**: Một người dùng thực tế có thể **đăng ký/đăng nhập** (`ST-103`) → **tạo & tối ưu prompt** (`ST-201`–`ST-203`) → **chạy `Execute Prompt` streaming trên OpenAI/Anthropic/Gemini** (`ST-301`, `ST-302`) → **lưu lịch sử version + execution + kiểm soát quota** (`ST-303`).
- Giúp kiểm chứng sớm toàn bộ đường ống: Next.js 16 ↔ Supabase Auth ↔ Drizzle/PostgreSQL RLS ↔ Vercel AI SDK v7 ↔ SSE Streaming.

---

## 2. Lộ trình Sprint 1–7 (MVP V1.0) & Tách Bạch V1.1 / V1.2+

| Sprint | Mục tiêu Sprint | Stories | Tổng Points (Relative) | Output chạy được |
| --- | --- | --- | --- | --- |
| **Sprint 1** | Scaffold, DB/RLS, Auth & App Shell | `ST-101`, `ST-102`, `ST-103`, `ST-104` | `23` | App chạy local/preview, login Supabase SSR, DB migrations + RLS active, Dashboard & Mode switch. |
| **Sprint 2** | Prompt Studio Core | `ST-201`, `ST-202`, `ST-203`, `ST-204` | `23` | Tạo/phân tích/tối ưu/so sánh/restore prompt, Prompt Library & Export `.md`/`.json`. |
| **Sprint 3** | Multi-provider Execution, Streaming & Quota *(Hoàn tất Vertical Slice)* | `ST-301`, `ST-302`, `ST-303` | `21` | `Execute Prompt` SSE streaming đa provider, Cancel/Retry, Execution History & Quota `429`. |
| **Sprint 4** | Requirement Analyzer & Clarification | `ST-401`, `ST-402` | `16` | Project CRUD, trích xuất requirement, câu hỏi clarification, Decision Log (`Confirmed`/`Assumed`/`Rejected`). |
| **Sprint 5** | Project Context & PRD Spec Generation | `ST-501`, `ST-502` | `13` | `ProjectContext`, stale detection khi đổi decision, sinh/sửa/export PRD an toàn XSS. |
| **Sprint 6** | Workspace Context Polish, Mobile UX & A11y | `ST-601` + ổn định E2E Workspace & chuẩn bị schema V1.1 *(chưa bật UI V1.1)* | `5` (+ buffer ổn định) | Trải nghiệm Mobile Tabs/Drawers hoàn chỉnh, keyboard accessibility, tích hợp trơn tru Studio ↔ Workspace. |
| **Sprint 7** | QA, Security Hardening, Monitoring & Beta Release | `ST-701` | `8` (+ bugfix buffer) | Toàn bộ `SEC-01`..`09` pass, secret scan sạch, logging/monitoring sẵn sàng cho MVP Beta. |

- **Post-MVP V1.1**: `EP-07` (`ST-801`, `ST-802`, `ST-803` — Tech Spec, Document Versioning, Immutable Context Snapshots, Roadmap DAG, Phase Prompts, Human Approval Gate, Inngest durable workflow nếu cần).
- **Post-MVP V1.2+**: `EP-08` (BYOK, Team Collaboration/RBAC, Sandboxed File Ingestion, GitHub/Codebase Integration, Sandbox Execution).
