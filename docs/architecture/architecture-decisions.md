# Architecture Decision Records (ADRs) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Quy ước trạng thái**: `Confirmed` | `Assumed` | `Pending` | `Rejected`

---

## ADR-0001: Áp dụng Kiến trúc Modular Monolith trên Next.js App Router
- **Status**: `Confirmed` (theo Project Contract)
- **Date**: 2026-12-01
- **Context**: PromptForge có hai phân hệ liên kết chặt (Prompt Studio và Development Workspace) và đang ở giai đoạn khởi đầu (greenfield, chưa có dữ liệu tải phân tán).
- **Decision**: Xây dựng một ứng dụng **Modular Monolith** duy nhất bằng Next.js App Router, tách rõ 4 lớp (`presentation`, `application`, `domain`, `infrastructure`) và các bounded modules độc lập.
- **Alternatives**:
  1. *Microservices ngay từ đầu* (`Rejected`): Tách Prompt Service, Workspace Service, AI Gateway Service riêng.
  2. *Monolith không phân lớp (nhúng DB/AI trực tiếp trong React/Route Handlers)* (`Rejected`): Khó test domain rules và khóa chặt vào vendor.
- **Consequences**:
  - *Tích cực*: Triển khai đơn giản trên Vercel, transaction DB đồng bộ giữa `prompts` và `projects`, dễ refactor, chi phí vận hành thấp.
  - *Tiêu cực / Rủi ro*: Cần kỷ luật kiểm soát dependency direction (tránh cross-module spaghetti) thông qua code review và lint rules.

---

## ADR-0002: Server-only AI Execution qua Provider Adapter Boundary
- **Status**: `Confirmed`
- **Date**: 2026-12-01
- **Context**: Ứng dụng hỗ trợ multi-provider (OpenAI, Anthropic, Gemini) và phải bảo vệ API keys tuyệt đối khỏi client bundle/logs.
- **Decision**: Mọi lời gọi AI chỉ chạy ở server thông qua `AIProviderPort` (domain/application interface) và được cài đặt bởi `VercelAISDKAdapter` (dùng `ai` v7.x + `@ai-sdk/*`).
- **Alternatives**:
  1. *Gọi AI trực tiếp từ client* (`Rejected`): Lộ API keys.
  2. *Dùng trực tiếp SDK từng hãng rải rác trong use cases* (`Rejected`): Khó chuẩn hóa lỗi, usage tracking và đổi model.
- **Consequences**:
  - *Tích cực*: Tách biệt domain khỏi Vercel AI SDK; chuẩn hóa `NormalizedAIError` và `usage` đồng nhất; dễ thay thế hoặc thêm provider mới.
  - *Tiêu cực / Rủi ro*: Cần viết thêm lớp mapping/adapter và unit test cho từng loại lỗi provider.

---

## ADR-0003: PostgreSQL (Supabase) + Drizzle ORM + Supabase SSR Auth
- **Status**: `Confirmed` (Stack định hướng; chi tiết pooler config `Confirmed` theo docs)
- **Date**: 2026-12-01
- **Context**: Cần CSDL quan hệ cho dữ liệu có cấu trúc, lịch sử bất biến (`prompt_versions`, `execution_runs`, `context_snapshots`), migration có thể review và xác thực an toàn.
- **Decision**: Dùng Supabase PostgreSQL kết hợp `drizzle-orm` + `postgres` (`postgres.js` với `{ prepare: false }` cho Transaction Pooler port `6543` trên Vercel, và Direct/Session port `5432` cho `drizzle-kit migrate`). Auth dùng `@supabase/ssr` (cookie-based) + server-side ownership checks kết hợp RLS.
- **Alternatives**:
  1. *Prisma ORM* (`Rejected`): Nặng hơn về binary/cold start trên serverless so với Drizzle.
  2. *Chỉ dùng Supabase JS client cho mọi query* (`Rejected`): Thiếu type-safe SQL migration workflow linh hoạt như Drizzle Kit.
- **Consequences**:
  - *Tích cực*: Migration SQL minh bạch, hiệu năng tốt trên serverless, auth SSR chuẩn Next.js 16.
  - *Tiêu cực / Rủi ro*: Phải duy trì đồng bộ giữa Drizzle schema và Supabase RLS policies trong SQL migrations.

---

## ADR-0004: Trì hoãn Durable Workflow (Inngest) sang V1.1
- **Status**: `Assumed` (Khuyến nghị kiến trúc, chờ PO chốt nếu V1.0 phát sinh job dài)
- **Date**: 2026-12-01
- **Context**: MVP V1.0 tập trung vào Prompt Studio (streaming/sync) và Workspace cơ bản (trích xuất requirement, clarification, PRD đơn lẻ). Chỉ V1.1 mới có chuỗi workflow nhiều phase chạy nền.
- **Decision**: **Không cài đặt Inngest ở MVP V1.0**. Thiết kế Application Use Cases sao cho có thể tách thành Inngest `step.run` ở V1.1 mà không sửa domain logic.
- **Alternatives**:
  1. *Tích hợp Inngest ngay từ MVP V1.0* (`Rejected` cho V1.0): Thêm cấu hình dev server (`localhost:8288`), webhook signing và độ phức tạp vận hành khi chưa có job nhiều bước.
- **Consequences**:
  - *Tích cực*: MVP tinh gọn, ít moving parts, dễ debug.
  - *Tiêu cực / Rủi ro*: Nếu một tác vụ sinh PRD lớn ở V1.0 gần chạm timeout serverless, cần giới hạn độ dài input hoặc nâng timeout route.
- **Triển khai Prompt 23 (V1.1)**: Dùng Inngest để đánh thức worker theo lịch khi bật tính năng. PostgreSQL giữ checkpoint, retry và approval. Đối chiếu SDK/deployment và trade-offs tại [báo cáo Sprint 6](../implementation/sprint-6-durable-workflows.md).

---

## ADR-0005: Cơ chế Rate Limiting & Quota bằng PostgreSQL Ledger cho MVP
- **Status**: `Assumed` (Tạm thời cho MVP V1.0)
- **Date**: 2026-12-01
- **Context**: MVP cần kiểm soát chi phí AI (`FLOW-L`) nhưng chưa có Redis/Upstash trong baseline stack.
- **Decision**: Theo dõi và kiểm tra quota theo `userId` trực tiếp qua bảng `usage_ledger` trong PostgreSQL ở giai đoạn MVP; giữ interface `QuotaGuardPort` để có thể gắn Redis/Upstash rate limiter ở edge khi lưu lượng tăng.
- **Alternatives**:
  1. *Thêm Upstash Redis ngay ở MVP* (`Pending` / hoãn): Thêm dịch vụ ngoài và biến môi trường khi chưa có tải cao.
- **Consequences**:
  - *Tích cực*: Không thêm hạ tầng mới ngoài Vercel + Supabase.
  - *Tiêu cực / Rủi ro*: Tốn thêm 1–2 query DB mỗi lượt gọi AI; chấp nhận được ở quy mô MVP.
