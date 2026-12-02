# System Architecture — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**:
  - [functional-specification.md](file:///d:/Project/BluePromt/docs/requirements/functional-specification.md)
  - [business-rules.md](file:///d:/Project/BluePromt/docs/requirements/business-rules.md)
  - [technology-stack.md](file:///d:/Project/BluePromt/docs/architecture/technology-stack.md)

---

## 1. Mục tiêu và Mô hình Kiến trúc Tổng thể

PromptForge áp dụng kiến trúc **Modular Monolith** trên nền **Next.js App Router** theo cấu trúc phân tầng **Clean / Hexagonal-inspired Layers** (`Presentation` → `Application` → `Domain` ← `Infrastructure`).

```mermaid
flowchart TB
    subgraph Presentation["Presentation Layer (Next.js App Router, React 19, shadcn/ui)"]
        UI["Pages / Components / Forms (Zod + RHF)"]
        API["Route Handlers & Server Actions"]
    end

    subgraph Application["Application Layer (Use Cases, AuthZ Guards, Orchestration)"]
        UC_PS["Prompt Studio Use Cases"]
        UC_DW["Development Workspace Use Cases"]
        UC_EX["Execution & Quota Use Cases"]
    end

    subgraph Domain["Domain Layer (Pure TypeScript, Zero Framework/SDK Imports)"]
        D_PR["Prompt & Versioning Rules"]
        D_PRJ["Project, Requirements & Decision Rules"]
        D_CTX["Context & DAG/Phase Rules"]
        PORTS["Ports: Repository Interfaces, AIProviderPort, AuditLoggerPort"]
    end

    subgraph Infrastructure["Infrastructure Layer"]
        DB["Drizzle ORM + PostgreSQL (Supabase)"]
        AUTH["Supabase Auth (@supabase/ssr)"]
        AI_ADAPTER["AI Provider Adapters (Vercel AI SDK: OpenAI, Anthropic, Gemini)"]
        INNGEST["Durable Workflow Adapter (Inngest - V1.1 Only)"]
    end

    UI --> API
    API --> Application
    Application --> Domain
    Infrastructure -.->|implements| PORTS
    Application --> PORTS
```

---

## 2. Bounded Modules & Dependency Direction

### 2.1 Nguyên tắc phụ thuộc (Dependency Rule)
1. **`domain/`** (lõi nghiệp vụ): Chỉ phụ thuộc TypeScript thuần và Zod (cho value object/schema domain). **Tuyệt đối không import** `next/*`, `react`, `drizzle-orm`, `@supabase/*`, hay `ai`/`@ai-sdk/*`.
2. **`application/`** (use cases): Điều phối domain entities, kiểm tra server-side authorization (`actorUserId`), quota, và gọi qua **Ports** (`PromptRepository`, `AIProviderPort`, `AuditEventPort`).
3. **`infrastructure/`** (adapters): Cài đặt cụ thể các Ports bằng Drizzle ORM, Supabase Auth, Vercel AI SDK adapters và Inngest (V1.1).
4. **`presentation/`** (`src/app/**`, `src/components/**`): Nhận input từ user, gọi Server Actions / Route Handlers, render UI responsive cho `general` và `technical` mode. Không chứa business rules hay truy vấn DB trực tiếp.

### 2.2 Danh sách Bounded Modules

| Module | Trách nhiệm cốt lõi | Entities / Aggregates chính |
| --- | --- | --- |
| `identity` | Xác thực phiên, hồ sơ người dùng, `experience_mode`, preferences mặc định | `UserProfile`, `UserPreferences` |
| `prompt-studio` | Tạo/phân tích/tối ưu/đánh giá prompt, biến `{{}}`, phiên bản bất biến, library, export | `Prompt`, `PromptVersion`, `PromptEvaluation` |
| `workspace` | Project, Brief, Requirement Analyzer, Clarification, Decision Log, Spec Generation (PRD/Tech Spec) | `Project`, `ProjectRequirement`, `DecisionRecord`, `ProjectDocument` |
| `context-workflow` | Quản lý `ProjectContext`, `ContextSnapshot` bất biến, `WorkflowPhase`, DAG dependency & Approvals (V1.1) | `ContextSnapshot`, `WorkflowPhase` |
| `ai-execution` | `AIProviderPort`, catalog model/capabilities, rate limit/quota, `ExecutionRun` history, normalized errors | `ExecutionRun`, `UsageLedger`, `NormalizedAIError` |
| `shared-kernel` | Zod boundary helpers, `DomainError`, `AuditEvent`, untrusted data delimiter/sanitizer | `Result`, `DomainError`, `AuditEvent` |

---

## 3. Server-only AI Execution & Provider Adapter Boundary

1. **Server-only Execution**:
   - Mọi lời gọi AI (`Generate Prompt`, `Analyze`, `Extract Requirements`, `Execute Prompt`, `Generate PRD`) chỉ chạy trong Server Route Handlers hoặc Server Actions.
   - API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`) chỉ đọc từ `process.env` trên server thông qua `env.server.ts` (validated bằng Zod khi khởi động).
2. **Provider Adapter Boundary (`AIProviderPort`)**:
   - Application layer gọi `aiProvider.generateText()`, `aiProvider.streamText()`, hoặc `aiProvider.generateStructured({ schema, ... })` thông qua `AIProviderPort`.
   - `VercelAISDKAdapter` dịch lời gọi chuẩn sang `ai` (`v7.x`) + `@ai-sdk/openai` / `@ai-sdk/anthropic` / `@ai-sdk/google`.
   - Mọi lỗi vendor (401, 429, 5xx, timeout, context limit) được bắt tại Adapter và chuyển thành `NormalizedAIError` (`code`, `userMessage`, `retryable`), đồng thời lọc bỏ chuỗi có khả năng chứa key/header nhạy cảm.
3. **Untrusted Data Isolation**:
   - Adapter/PromptBuilder tách biệt `systemInstruction` (trusted) với `userInput` / `variables` / `projectBrief` (untrusted, được bọc delimiter rõ ràng).

---

## 4. Phân loại Giao thức Thực thi: Sync vs Streaming vs Background Job

| Tác vụ | Cơ chế thực thi | Lý do kiến trúc |
| --- | --- | --- |
| CRUD (Library, Project, Requirements, Decisions, Preferences, Restore, Export) | **Sync Request** (Server Action / REST Route Handler) | Thời gian phản hồi < 300ms, cần consistency tức thì. |
| `Execute Prompt` (`FLOW-F`) | **Streaming Response** (HTTP Stream / SSE qua Route Handler + `streamText`) | Phản hồi dài cần hiển thị từng token ngay lập tức, hỗ trợ `AbortController` để Cancel. |
| `Analyze Prompt`, `Optimize Prompt`, `Extract Requirements`, `Generate PRD` (MVP V1.0) | **Sync Structured Request** (có timeout giới hạn & loading state) | Một lượt gọi AI trả JSON/Markdown trong vài giây; không cần queue phức tạp ở MVP. |
| Multi-phase Workflow / Tạo toàn bộ Spec + Roadmap nhiều bước (`FLOW-J` V1.1) | **Background Durable Workflow** (Inngest `step.run`) | Nhiều lời gọi AI nối tiếp có nguy cơ vượt serverless function timeout; cần checkpoint và retry từng bước. |

---

## 5. Logging, Monitoring, Caching & Rate Limiting

- **Logging & Monitoring**: Structured JSON logs ở server (gồm `requestId`, `userId`, `module`, `eventType`, `latencyMs`, `errorCode`); **cấm log** raw API keys, auth tokens, hoặc nội dung prompt nhạy cảm ở mức info/error. Tích hợp error tracking & Vercel Analytics/Logs khi triển khai.
- **Caching**:
  - Catalog model/capabilities (static/config): cache trong bộ nhớ server.
  - Dữ liệu người dùng (`prompts`, `projects`, `execution_runs`): **không cache dùng chung**; dùng Next.js dynamic rendering (`no-store`) kết hợp revalidation theo `userId` để tuyệt đối tránh rò rỉ chéo người dùng.
- **Rate Limiting & Quota**:
  - Kiểm tra quota theo `userId` ở server trước mỗi lượt gọi AI (dựa trên `usage_ledger` trong PostgreSQL cho MVP; có thể bổ sung Upstash/Redis rate limiter ở edge nếu lưu lượng tăng cao).
