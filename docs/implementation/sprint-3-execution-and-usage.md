# Sprint 3 — Prompt execution, streaming và usage

Ngày triển khai 02/12/2026. Phạm vi gồm thực thi văn bản từ phiên bản Prompt Studio đã lưu, lịch sử, usage và quota cho thao tác Execute.

## Cách chạy

1. Áp dụng migration `0003_execution_pipeline.sql` bằng workflow Drizzle trên môi trường đích đã xác định. Role runtime phải có quyền server-side cần thiết để ghi execution, usage và quota. Migration đưa các model thực thi được hỗ trợ vào DB catalog.
2. Cấu hình ít nhất một trong các biến `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` ở server. Catalog thực thi chỉ trả model có mapping DB đang bật, capability tương ứng và provider có key server.
3. Từ Prompt Library, mở màn hình phiên bản, chọn version, provider và model, nhập biến rồi chạy. Mở **Executions** để lọc lịch sử, kiểm tra usage/quota và xem kết quả của từng lượt.

Google catalog sử dụng `gemini-3.5-flash-lite`, là ID thay thế được Google công bố cho mặc định 2.5 Flash. Các row lịch sử trong DB vẫn giữ model gốc. Alias `gemini-3.1-pro` bị loại khỏi danh sách chạy. [Thông báo deprecation của Google](https://aistudio.google.com/docs/deprecations#gemini-2-5-flash-models) · [Thông số Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

## Execution contract

| Endpoint | Hành vi |
| --- | --- |
| `GET /api/ai/models?purpose=execution` | Catalog khả dụng có auth, gồm provider, model, streaming và abort capability. Dựa trên giao của allowlist tĩnh, flags DB và cấu hình server. |
| `POST /api/prompts/{promptId}/execute` | Kiểm tra session, owner/version, biến, capability và quota. Payload gồm `versionNumber`, `provider`, `modelId`, `variables` và `stream`. Header `Idempotency-Key` bắt buộc. Schema từ chối trường ngoài contract, bao gồm bất kỳ provider secret nào. |
| `GET /api/executions` và `GET /api/executions/{executionId}` | Lịch sử owner-scoped, cursor theo ID, filter prompt/status, text, partial, model thực trả, lỗi hành động được và usage. |
| `POST /api/executions/{executionId}/cancel` | Idempotent. Pending hủy ngay. Running trả về trạng thái hiện tại cùng `cancelRequested` khi yêu cầu đã ghi nhận. |
| `GET /api/usage/quota` và `GET /api/usage/history` | Quota snapshot theo hai kỳ UTC. Usage history có cursor và khoảng ngày `from` inclusive, `to` exclusive, ISO date hoặc timestamp có timezone. |

`ExecutionService` resolve version theo owner và chỉ nội suy biến trong phần nội dung gửi dưới vai trò user. Lượt mới được tạo `pending` (queued), chuyển `running` khi worker request claim được lượt, sau đó chốt một lần thành `succeeded`, `failed` hoặc `cancelled`. Transaction final đồng thời cập nhật output, usage, quota và event. SSE `completed` tương ứng với DB `succeeded`. Các policy SQL chặn app-user direct writes và trigger DB kiểm tra chủ sở hữu version.

- Lượt mới với `stream:true` trả `text/event-stream` cùng `X-Execution-Id`. Event theo thứ tự `started`, `delta`/`metadata` tùy diễn tiến, rồi một trong `completed`, `failed`, `cancelled` sau khi DB chốt. SSE heartbeat là comment. Nếu lỗi persistence xảy ra trước lúc chốt, stream đóng và client tra lại trạng thái qua detail.
- `stream:false` trả JSON. Lỗi sau khi tạo record vẫn giữ ID qua header để mở lịch sử. Request lặp lại cùng key và payload nhận lại resource JSON `replayed:true`, kể cả khi lần đầu dùng SSE. Cùng key khác payload trả `409`. Retry tường minh tạo key mới. SDK không tự retry execution.
- Khi client mất kết nối sau khi nhận ID, UI đọc/poll detail của lượt cũ. Khi chưa có ID, nút kết nối lại gửi đúng payload cùng key đã lưu trong bộ nhớ. Reload có thể mở lại lượt đã tạo từ history. Server không replay delta hoặc tự tạo lượt mới.
- Disconnect báo abort qua request/stream transport khi runtime truyền tín hiệu. Cancel endpoint ghi intent vào DB để worker của instance đang xử lý thấy trong khoảng một giây. Khi upstream không ngừng đúng lúc, PromptForge dừng nhận output và ghi nhận trạng thái theo app, còn provider có thể tiếp tục tính phí. Model không streaming chạy qua JSON.
- Partial text được checkpoint tối đa một lần mỗi giây khi thay đổi và lưu lại khi chốt fail/cancel, tối đa 200.000 ký tự. Khi process bị dừng đột ngột, đoạn phục hồi là checkpoint gần nhất. Lease 75 giây cho phép claim/detail/history/quota dọn lượt active đã hết hạn. Timeout gọi provider là 45 giây. Không có worker nền hoặc cơ chế replay segment.

## Usage và quota

- PostgreSQL khóa row quota theo owner trước khi claim. Một unique index theo `(user_id, idempotency_key)` và kiểm tra lại trong transaction xử lý request đồng thời. Quota ngày đếm lượt được nhận vào hệ thống, kể cả lượt hủy hoặc lỗi. Quota tháng bao gồm budget đã giữ, usage đối soát và reservation còn thiếu usage. Cửa sổ theo thời điểm tạo execution ở UTC, mặc định 100 lượt/ngày và 500.000 token/tháng theo schema quota hiện hữu.
- Reservation là budget estimate dựa trên UTF-8 byte count, phần dư cho framing và giới hạn output tối đa 4.096 token. Đây là kiểm tra admission phía server. Khi upstream trả usage đầy đủ, hệ thống đối soát theo usage đó. Nếu chỉ có một phần hoặc không có, hệ thống giữ reservation bảo thủ. Token của lượt chưa dispatch được giải phóng. Số liệu provider có thể vượt dự toán và được tính vào lần admission sau. Quota này chỉ áp dụng cho Execute. Các tác vụ Analyze/Generate/Evaluate hiện có đường gọi riêng.
- Adapter bảo toàn count có thực, phân biệt `null` với số 0 đã báo, giữ các số cache/reasoning được hỗ trợ và allowlist raw counters theo provider. Dùng total do provider trả khi có. Khi có cả input và output, tổng cộng được gắn nguồn `derived`. Không lưu raw response, provider secret hoặc giá trị biến riêng trong execution record. Output của model có thể chứa nội dung user đưa vào prompt.
- `cost` là `null` ở MVP này vì chưa có pricing configuration được xác minh cho model/tier. Các số budget của quota giữ riêng khỏi usage thực tế hiển thị. [AI SDK streaming/usage](https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text) · [Gemini usage metadata](https://ai.google.dev/api/generate-content)

## Kiểm thử

- `pnpm lint`, `pnpm exec next typegen`, `pnpm typecheck` và `pnpm build` pass trên snapshot cô lập. `pnpm test` với PostgreSQL local pass 60/60, gồm 10 integration tests. Bộ integration được chạy lại trên database trống thứ hai sau khi thêm xử lý lượt pending cũ, 10/10 pass.
- Unit tests bao phủ quota UTC, provenance/token thiếu, parser SSE, mất kết nối và retry cùng key từ UI.
- Bộ integration `execution-pipeline.integration.test.ts` gọi các route handler thật với mock identity và provider, migration thật và nhiều kết nối PostgreSQL. Đặt `PROMPTFORGE_TEST_DATABASE_URL` tới một database loopback trống có tên `promptforge_execution_test` hoặc `promptforge_execution_test_<suffix>`, account test có quyền tạo role/schema. Chạy `pnpm exec vitest run src/modules/ai-execution/infrastructure/execution-pipeline.integration.test.ts`. Bộ test bao phủ SSE/JSON thành công, quota đồng thời, lỗi provider/rate limit, output lỗi, disconnect, cancel, retry, idempotency, lease expiry, ownership, RLS và direct write.
- Smoke browser pass 3/3 qua `pnpm test:e2e --config audit-playwright.config.ts`, với config tạm ngoài repo dùng Chrome đã cài. Migration được áp dụng trên PostgreSQL test cô lập. Provider live, Auth Supabase đích và transport trên môi trường deploy cần được xác minh khi có môi trường được chỉ định.
