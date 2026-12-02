# AI Platform Architecture — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày kiểm chứng tài liệu chính thức**: 2026-12-01
- **Providers ban đầu**: OpenAI, Anthropic, Google Gemini
- **SDK nền tảng**: Vercel AI SDK (`ai` v7.x) + provider packages (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`) bọc sau `AIProviderPort` riêng của PromptForge.

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Thiết kế tầng nền tảng AI độc lập với UI và từng nhà cung cấp (provider-agnostic), đảm bảo mọi tác vụ AI trong Prompt Studio và Development Workspace chạy an toàn ở server, chuẩn hóa schema vào/ra, kiểm soát chi phí/retry và bảo vệ secrets tuyệt đối.

### Phạm vi
Bao phủ kiến trúc AI Platform, cơ chế chuyển đổi JSON Schema + Zod validation, cách ly untrusted data, bảo mật secrets/logging và kết nối tới 7 tài liệu trong `docs/ai/`. Không triển khai code provider thực thi trong phase này.

---

## 2. Luồng Kiến trúc AI Execution

```mermaid
flowchart LR
    APP["Application Use Case (Task Runner / Execute Prompt)"] --> REG["AI Task Registry + Model Registry"]
    REG --> GUARD["QuotaGuard & Capability Check"]
    GUARD --> PORT["AIProviderPort (Domain Interface)"]
    PORT --> ADAPTER["VercelAISDKAdapter (Infrastructure)"]
    ADAPTER --> OAI["@ai-sdk/openai -> OpenAI"]
    ADAPTER --> ANT["@ai-sdk/anthropic -> Anthropic"]
    ADAPTER --> GEM["@ai-sdk/google -> Google Gemini"]
    ADAPTER --> ZOD["Server-side Zod Final Validation"]
    ZOD --> LOG["Safe Audit / Usage / Provider Request Logs (No Secrets)"]
```

---

## 3. Nguyên tắc Cốt lõi

1. **Server-only Secrets**:
   - `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` chỉ được đọc tại `env.server.ts` trên server.
   - Tuyệt đối không truyền API key qua props, client bundle, HTTP response, hoặc bảng `ai_providers` trong PostgreSQL.
2. **Untrusted Data Isolation**:
   - Mọi dữ liệu người dùng (`rawPrompt`, `variables`, `projectBrief`, `clarificationAnswers`) và output AI trước đó được đặt trong `user` message với delimiter rõ ràng, tách biệt khỏi `systemInstruction` của từng AI Task.
3. **Schema-driven & Double Validation**:
   - Trong Vercel AI SDK v7.x (đã xác minh `2026-12-01` trên `ai-sdk.dev`), `generateText` và `streamText` sử dụng `output: Output.object({ schema })` (thay thế cho `generateObject` cũ).
   - Hệ thống chuyển đổi Zod v4 schema nội bộ thành định dạng provider hỗ trợ (xem mục 4) và **luôn chạy `zodSchema.safeParse()` ở server lần cuối** trước khi trả dữ liệu về domain/DB.
4. **An toàn Logging**:
   - `provider_request_logs` chỉ lưu `requestId`, `userId`, `taskType`, `providerSlug`, `modelSlug`, `httpStatus`, `normalizedErrorCode`, `latencyMs`.
   - Không log raw `Authorization` header, `x-api-key`, hay nội dung nhạy cảm không cần thiết.

---

## 4. Chuyển đổi JSON Schema & Validate Output bằng Zod

1. **Định nghĩa chuẩn nội bộ**: Mọi Task trong `AI Task Registry` định nghĩa `inputSchema` và `outputSchema` bằng **Zod v4** (lưu ý đặt `.describe()` ở cuối chuỗi method theo khuyến nghị chính thức của `ai-sdk.dev`).
2. **Chuyển đổi sang format từng Provider**:
   - Qua `Output.object({ schema })` của Vercel AI SDK v7.x (hoặc `z.toJSONSchema(schema)` khi cần gửi trực tiếp):
     - **OpenAI**: Ánh xạ sang `response_format: { type: "json_schema", json_schema: { strict: true, schema } }` (yêu cầu `additionalProperties: false` và mọi property nằm trong `required`; lưu ý tránh các keyword JSON Schema không được OpenAI strict mode hỗ trợ).
     - **Anthropic**: Ánh xạ sang `output_config.format` (`type: "json_schema"`) với constrained decoding (xác minh `docs.anthropic.com` / `platform.claude.com`, `2026-12-01`).
     - **Google Gemini**: Ánh xạ sang `response_mime_type: "application/json"` + `response_schema` (hỗ trợ `anyOf`, `$ref`, `minimum`/`maximum`, `prefixItems` theo `ai.google.dev`, `2026-12-01`).
3. **Final Server-side Zod Validation**:
   - Sau khi nhận text/object từ provider, server **bắt buộc** chạy `outputSchema.safeParse(rawOutput)`.
   - Nếu fail: không lưu vào DB, phân loại là `INVALID_AI_STRUCTURED_OUTPUT` và áp dụng chính sách retry an toàn.
