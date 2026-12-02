# Streaming Contract — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Endpoint áp dụng**: `POST /api/prompts/{promptId}/execute` (khi `stream: true`)

---

## 1. Đánh giá Transport (SSE vs WebSocket)

- **Lựa chọn**: **Server-Sent Events (SSE)** (`Content-Type: text/event-stream; charset=utf-8`) trên Next.js 16 App Router Route Handler (`ReadableStream`).
- **Lý do**:
  1. Tương thích gốc với Vercel Serverless / Edge Functions (WebSocket stateful server không phù hợp trên Vercel serverless).
  2. Luồng execute prompt là một chiều từ server → client; client chỉ cần gửi request `POST` và hủy qua `AbortController` hoặc `POST /api/executions/{executionId}/cancel`.
  3. Client không bao giờ gọi trực tiếp OpenAI/Anthropic/Gemini; toàn bộ API keys giữ ở server.

---

## 2. Định nghĩa SSE Event Types

Mỗi sự kiện tuân theo chuẩn SSE: `event: <type>\ndata: <json>\n\n`.

| Event Type | Thời điểm phát | Payload `data` |
| --- | --- | --- |
| `started` | Ngay sau khi tạo `prompt_executions` (`status='pending'`) | `{ "executionId": "uuid", "promptVersionId": "uuid", "provider": "openai", "model": "gpt-4o", "contextSnapshotId": null }` |
| `delta` | Mỗi token/chunk văn bản nhận từ `AIProviderPort.streamText` | `{ "text": "chunk..." }` |
| `metadata` | Thông tin bổ sung trước hoặc cuối stream (quota warning, finishReason) | `{ "quotaWarning": false, "finishReason": "stop" }` |
| `completed` | Kết thúc thành công, DB đã cập nhật `status='succeeded'` | `{ "executionId": "uuid", "usage": { "inputTokens": 120, "outputTokens": 340, "totalTokens": 460 }, "latencyMs": 1420 }` |
| `failed` | Lỗi provider hoặc timeout, DB đã cập nhật `status='failed'` | `{ "executionId": "uuid", "error": { "code": "PROVIDER_TIMEOUT", "message": "...", "retryable": true } }` |
| `cancelled` | User hủy stream, DB đã cập nhật `status='cancelled'` | `{ "executionId": "uuid", "partialSaved": true }` |

---

## 3. Reconnect, Cancel Semantics & Lưu Partial Output

1. **Cancel Semantics**:
   - Client nhấn **Cancel** → kích hoạt `AbortController.abort()` trên kết nối `fetch` **và** tùy chọn gọi `POST /api/executions/{executionId}/cancel` (đảm bảo idempotent).
   - Server bắt `abortSignal` → dừng đọc stream từ provider adapter ngay lập tức, cập nhật `prompt_executions`: `status = 'cancelled'`, `output_text = accumulatedBuffer` (lưu lại phần partial output đã nhận), `completed_at = now()`, và ghi `execution_events` (`event_type = 'execution_cancelled'`).
2. **Reconnect / Mất mạng giữa chừng**:
   - Vì `POST` stream không tự động replay để tránh nhân đôi chi phí AI (`BR` chống double-billing), nếu kết nối đứt giữa chừng, client kiểm tra trạng thái qua `GET /api/executions/{executionId}` để lấy `status` và `output_text` đã lưu trên server (nếu đã hoàn tất hoặc cancelled), hoặc cho phép user nhấn **Retry** tạo `executionId` mới.
3. **Không tự retry ngầm khi đã phát `delta`**: Một khi đã có `delta` đầu tiên, server không tự động retry provider để tránh nối hai câu trả lời hỏng với nhau.
