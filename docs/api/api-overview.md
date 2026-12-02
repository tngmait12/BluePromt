# API Overview — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **API Version**: `/api` (v1)
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**:
  - [endpoint-contracts.md](file:///d:/Project/BluePromt/docs/api/endpoint-contracts.md)
  - [error-catalog.md](file:///d:/Project/BluePromt/docs/api/error-catalog.md)
  - [streaming-contract.md](file:///d:/Project/BluePromt/docs/api/streaming-contract.md)
  - [openapi.yaml](file:///d:/Project/BluePromt/docs/api/openapi.yaml)

---

## 1. Quy ước Chung

1. **Base Path & Transport**: Next.js 16 App Router Route Handlers (`/api/**`), JSON UTF-8 (`application/json`) và SSE (`text/event-stream`) cho streaming.
2. **Authentication**: Cookie-based Supabase Auth (`@supabase/ssr`). Mọi endpoint (trừ healthcheck nếu có) yêu cầu session hợp lệ; request chưa xác thực trả `401 AUTH_REQUIRED`.
3. **Authorization**: Server kiểm tra ownership (`resource.userId === session.user.id` hoặc qua parent `projects.userId`) trước mọi thao tác. RLS là lớp bổ sung.
4. **Validation**: Mọi `params`, `query`, và `body` đều parse qua **Zod v4**; thất bại trả `400 VALIDATION_ERROR` kèm `details[]`.
5. **Standard Envelope**:
   - **Success**: `{ "ok": true, "requestId": "uuid", "data": ..., "meta"?: { "pagination"?: ..., "quotaWarning"?: ... } }`
   - **Error**: `{ "ok": false, "requestId": "uuid", "error": { "code": "...", "message": "...", "retryable": false, "details"?: [...] } }`
6. **Pagination, Filter & Sort**:
   - Query params chuẩn cho list endpoints: `limit` (default `20`, max `100`), `cursor` (hoặc `page` + `pageSize`), `sortBy`, `sortOrder` (`asc` | `desc`).
7. **Idempotency**:
   - Các mutation quan trọng và AI execution hỗ trợ header `Idempotency-Key` (UUID/string <= 128 ký tự) để chống double-click hoặc retry trùng lặp tạo nhân đôi chi phí/version.
8. **Cache Policy**: Dữ liệu người dùng luôn trả `Cache-Control: no-store`.
