# Workflow Orchestration Design — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [system-architecture.md](file:///d:/Project/BluePromt/docs/architecture/system-architecture.md), [architecture-decisions.md](file:///d:/Project/BluePromt/docs/architecture/architecture-decisions.md) (`ADR-0004`)

---

## 1. Phân biệt Sync Request vs Streaming vs Background Durable Workflow

| Loại tác vụ | Mô hình chạy | Timeout & Checkpoint | Release |
| --- | --- | --- | --- |
| CRUD, Analyze, Optimize, Evaluate, Extract Requirements, Generate PRD đơn lẻ | **Short Sync Request** (Route Handler) | Timeout 30–60s; không cần checkpoint nhiều bước | MVP/V1.0 |
| `Execute Prompt` (`FLOW-F`) | **SSE Streaming Request** | Timeout stream theo Vercel/provider; lưu partial buffer nếu cancel | MVP/V1.0 |
| Sinh chuỗi Spec + Roadmap + Phase Prompts nhiều bước (`FLOW-J`) | **Background Durable Workflow** (Inngest `step.run`) | Mỗi bước là một checkpoint bền vững; tự resume từ bước lỗi | V1.1 |

---

## 2. Cơ chế Idempotency, Deduplication, Retry & Timeout

1. **Idempotency Key & Deduplication**:
   - Client gửi `Idempotency-Key` cho `POST /prompts`, `.../optimize`, `.../execute`, `.../specs/generate`, `.../approve`.
   - Server kiểm tra `(userId, endpoint, idempotencyKey)` trong cửa sổ ngắn (ví dụ 24h). Nếu trùng payload -> trả kết quả cũ; nếu khác payload -> trả `409 CONFLICT_STATE`.
   - Với Background Workflow (V1.1), Inngest event ID gắn với `projectId + workflowRunId + stepKey` để chống trigger trùng lặp.
2. **Checkpoint & Retry (V1.1)**:
   - Mỗi phase/step trong Inngest được bọc trong `step.run(stepId, ...)`. Nếu Step 2 lỗi `PROVIDER_UNAVAILABLE`, Step 1 không bị chạy lại.
   - `maxRetries` giới hạn tối đa `2` lần cho structured steps; không tự retry khi lỗi là `NON_RETRYABLE` (`QUOTA_EXCEEDED`, `MODEL_CAPABILITY_MISMATCH`, `PREREQUISITE_NOT_MET`).
3. **Human Approval Gate (Không tự bypass)**:
   - Sau khi phase prompt chạy xong và có kết quả, workflow **dừng ở trạng thái chờ (`awaiting_approval`)** (hoặc `step.waitForEvent` trong Inngest V1.1).
   - Chỉ khi user gọi tường minh `POST /api/projects/{projectId}/phases/{phaseId}/approve` (và server xác nhận mọi prerequisite đã `approved`), phase mới chuyển `approved` và mở khóa phase tiếp theo.
