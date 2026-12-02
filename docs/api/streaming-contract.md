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
| `completed` | Kết thúc thành công, DB đã cập nhật `status='succeeded'` | `{ "executionId": "uuid", "usage": { "inputTokens": 120, "outputTokens": 340, "totalTokens": 460, "totalSource": "provider" }, "latencyMs": 1420 }`. Counter có thể là `null`. |
| `failed` | Lỗi provider hoặc timeout, DB đã cập nhật `status='failed'` | `{ "executionId": "uuid", "error": { "code": "PROVIDER_TIMEOUT", "message": "...", "retryable": true } }` |
| `cancelled` | User hủy stream, DB đã cập nhật `status='cancelled'` | `{ "executionId": "uuid", "partialSaved": true }` |

---

## 3. Reconnect, Cancel Semantics & Lưu Partial Output

1. **Cancel**. Client gửi `POST /api/executions/{executionId}/cancel` khi đã biết ID. Pending hủy ngay, running ghi intent để request đang xử lý dừng đọc và chuyển abort xuống provider. DB lưu partial output rồi phát `cancelled` nếu transport còn mở. Provider có thể tiếp tục xử lý hoặc tính phí nếu upstream không đáp ứng abort.
2. **Reconnect**. SSE mới trả header `X-Execution-Id`. Khi mất kết nối với ID đã biết, client lấy kết quả/checkpoint qua `GET /api/executions/{executionId}`. Khi chưa biết ID, client gửi lại cùng payload và `Idempotency-Key`. Duplicate trả JSON mô tả lượt đã có. Stream không replay delta. Retry tường minh tạo key và execution mới.
3. **Partial và terminal events**. Text được checkpoint tối đa mỗi giây khi có thay đổi và chốt khi kết thúc. Sau hard crash, lượt hết lease được xử lý trên lần đọc/claim tiếp theo. Nếu DB chưa chốt do lỗi persistence, stream đóng để client reconnect. SSE phát terminal event sau khi DB chốt.
4. **Retry**. Execution tắt retry tự động của SDK. Client dùng lịch sử để xác nhận kết quả trước khi tạo lượt chạy mới.
