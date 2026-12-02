# Information Architecture — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Định hướng thiết kế**: Professional AI Workspace — tối giản, có cấu trúc, năng suất cao; không lấy chatbot truyền thống làm bố cục duy nhất.
- **Tham chiếu**: [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md), [user-flows.md](file:///d:/Project/BluePromt/docs/requirements/user-flows.md)

---

## 1. Cấu trúc Điều hướng & Screen Map

```mermaid
flowchart TB
    PUB["/ (Marketing / Landing)"] --> AUTH["/auth (Sign In / Sign Up)"]
    AUTH --> ONB["/onboarding (Guided vs Advanced & Defaults)"]
    ONB --> DASH["/dashboard (Workspace Hub)"]

    subgraph APP_SHELL["Authenticated App Shell (Sidebar + Topbar)"]
        DASH --> STUDIO["/studio (Prompt Studio)"]
        DASH --> LIB["/library (Prompt Library)"]
        DASH --> EXEC["/executions (Execution History)"]
        DASH --> PRJ["/projects (Project List & Create)"]
        DASH --> SET["/settings (Account, Providers, Usage)"]

        LIB --> P_DET["/prompts/:id (Prompt Studio Loaded)"]
        P_DET --> P_VER["/prompts/:id/versions (Editor & Version Compare)"]
        EXEC --> E_DET["/executions/:id (Execution Detail)"]
        SET --> SET_PROV["/settings/providers (Provider & Model Catalog)"]
        SET --> SET_USE["/settings/usage (Usage & Quota)"]

        PRJ --> PRJ_OV["/projects/:id (Project Overview)"]
        PRJ_OV --> PRJ_REQ["/projects/:id/requirements (Requirements & Clarification)"]
        PRJ_OV --> PRJ_SPEC["/projects/:id/specs (PRD / Tech Spec Viewer & Editor)"]
        PRJ_OV --> PRJ_DEC["/projects/:id/decisions (Decisions Log)"]
        PRJ_OV --> PRJ_ROAD["/projects/:id/roadmap (Roadmap / Phase Board - V1.1)"]
        PRJ_ROAD --> PRJ_PH["/projects/:id/phases/:phaseId (Phase Detail & Approval - V1.1)"]
        PRJ_PH --> STUDIO
    end
```

---

## 2. Hai Chế độ Người dùng (User Modes)

Hai chế độ dùng **chung 100% domain/business logic và API**, chỉ khác nhau ở mật độ hiển thị UI và mức độ trợ giúp:

| Tiêu chí | Guided Mode (`experience_mode: 'general'`) | Advanced Mode (`experience_mode: 'technical'`) |
| --- | --- | --- |
| **Đối tượng** | General users (Minh, Linh) | Technical users (Hùng, Thảo) |
| **Ngôn ngữ UI** | Thân thiện, ít thuật ngữ kỹ thuật, có tooltip giải thích | Thuật ngữ chuẩn (`systemPrompt`, `variablesSchema`, `temperature`, `maxOutputTokens`, `ContextSnapshot`) |
| **Bố cục Prompt Studio** | Step-by-step có hướng dẫn (Input → Phân tích & Làm rõ → Kết quả → Chạy thử) | Multi-pane đồng thời (Input/System + Analysis/Clarify + Editor/Diff + Execution Runner) |
| **Tham số AI** | Chọn mục tiêu/tốc độ hoặc model gợi ý sẵn | Chọn trực tiếp Provider, Model, Temperature, Max Output Tokens, Streaming toggle |

---

## 3. Điều hướng Cấp cao (Navigation Hierarchy)

1. **Global Primary Sidebar (Desktop) / Bottom Nav + Drawer (Mobile)**:
   - Dashboard (`/dashboard`)
   - Prompt Studio (`/studio`)
   - Prompt Library (`/library`)
   - Executions (`/executions`)
   - Projects (`/projects`)
   - Settings & Usage (`/settings`)
2. **Project Workspace Sub-Navigation** (khi ở trong `/projects/:id/*`):
   - Tabs ngang (Desktop/Tablet) / Scrollable Tab Bar (Mobile) liên kết trực tiếp giữa: **Overview** | **Requirements & Clarification** | **Specifications** | **Decisions Log** | **Roadmap & Phases** *(V1.1)* | **Executions**.
3. **Top Utility Bar**:
   - Breadcrumbs, nút chuyển nhanh `Guided` / `Advanced` mode, chỉ báo Quota còn lại (badge gọn), User Menu.
