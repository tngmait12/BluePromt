# Data Flow & Trust Boundaries — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [system-architecture.md](file:///d:/Project/BluePromt/docs/architecture/system-architecture.md), [deployment-topology.md](file:///d:/Project/BluePromt/docs/architecture/deployment-topology.md)

---

## 1. Tài sản cần bảo vệ (Protected Assets)

| Asset ID | Tài sản | Phân loại | Nguy cơ chính nếu lộ/hỏng |
| --- | --- | --- | --- |
| `AST-01` | User identity & session cookies | Critical | Chiếm quyền tài khoản (ATO), truy cập trái phép |
| `AST-02` | Prompt & `prompt_versions` history | Confidential | Lộ IP/nghiệp vụ của user, sửa đổi lịch sử |
| `AST-03` | Project requirements, specs & private documents | Confidential | Lộ ý tưởng sản phẩm, cross-tenant leakage |
| `AST-04` | AI Provider credentials (`OPENAI_*`, `ANTHROPIC_*`, `GOOGLE_*`) | Critical Secret | Chiếm dụng API key, phát sinh chi phí lớn |
| `AST-05` | AI execution inputs & outputs | Confidential | Prompt injection, XSS khi render output, rò rỉ dữ liệu |
| `AST-06` | Usage & quota metadata (`usage_quotas`, `usage_records`) | Internal / Integrity | Gian lận quota, Denial of Wallet |
| `AST-07` | Internal system prompts & AI task configurations | Internal IP | Trích xuất system prompt, bẻ khóa rubric/luồng |

---

## 2. Data Flow Diagram & Trust Boundaries

```mermaid
flowchart TB
    subgraph TB1["Trust Boundary 1: Untrusted Client / Browser"]
        USER["User (General / Technical)"]
        UI["Next.js Client Components (Markdown Renderer, Forms)"]
    end

    subgraph TB2["Trust Boundary 2: Vercel Edge & Next.js Server (Trusted Compute)"]
        MW["Middleware (Supabase Auth Token Refresh)"]
        API["Route Handlers (Zod Validation + AuthZ + Idempotency + QuotaGuard)"]
        APP["Application & Domain (Untrusted Data Delimiters)"]
        ADAPTER["AIProviderPort Adapter (Server-only Secrets)"]
    end

    subgraph TB3["Trust Boundary 3: Data & Auth Store (Supabase)"]
        AUTH["Supabase Auth"]
        PG["PostgreSQL + RLS + Immutable Triggers"]
    end

    subgraph TB4["Trust Boundary 4: External Untrusted/Semi-trusted AI Vendors"]
        AI["OpenAI / Anthropic / Google Gemini APIs"]
    end

    USER -->|Untrusted Input| UI
    UI -->|HTTPS + Cookie Session| MW
    MW --> API
    API -->|Verify Session| AUTH
    API --> APP
    APP -->|Parameterized Drizzle + userId| PG
    APP --> ADAPTER
    ADAPTER -->|Server API Key + Isolated Untrusted Payload| AI
    AI -->|Untrusted AI Output| ADAPTER
    ADAPTER -->|Zod Validate & Sanitize| API
```

---

## 3. Các ranh giới tin cậy (Trust Boundaries)

1. **`TB-1 -> TB-2` (Browser → Next.js Server)**: Mọi cookie, header, URL param, JSON body từ client đều không đáng tin; bắt buộc xác thực session, kiểm tra ownership và parse Zod trước khi xử lý.
2. **`TB-2 -> TB-3` (Server → Supabase PostgreSQL)**: Server truyền `userId` đã xác thực trong mọi query (`AND user_id = ...`), đồng thời PostgreSQL RLS đóng vai trò chốt chặn thứ hai.
3. **`TB-2 -> TB-4` (Server → External AI Vendors)**: API keys không rời khỏi `TB-2`. Dữ liệu user gửi đi được đánh dấu untrusted; mọi dữ liệu AI trả về quay lại `TB-2` đều bị coi là **untrusted output** và phải qua Zod validation + XSS sanitization trước khi lưu/render.
