# Provider Implementation Notes — PromptForge

- **Ngày kiểm tra tài liệu chính thức**: 2026-12-02
- **Installed SDK Versions**:
  - `ai`: `7.0.186`
  - `@ai-sdk/openai`: `4.0.126`
  - `@ai-sdk/anthropic`: `4.0.112`
  - `@ai-sdk/google`: `4.0.129`

---

## 1. Nguồn tài liệu chính thức đã xác minh

1. **Vercel AI SDK (`https://ai-sdk.dev`)**:
   - `generateText` và `streamText` hỗ trợ `output: Output.object({ schema })` (thay thế `generateObject` cũ) và `abortSignal` để hủy request phía server khi client ngắt kết nối.
   - `streamText` cung cấp `fullStream` với các part chuẩn: `'text-delta'`, `'reasoning-delta'`, `'error'`, cùng `usage` và `finishReason` sau khi hoàn tất.
2. **OpenAI (`https://platform.openai.com/docs/models`, `https://platform.openai.com/docs/guides/structured-outputs`)**:
   - Hỗ trợ streaming và native Structured Outputs (`json_schema` với `strict: true`).
   - Dòng model tham chiếu đã xác minh: `gpt-4o` (128K context, 16,384 max output), dòng `gpt-5.2` (400K context, 128K max output).
3. **Anthropic (`https://docs.anthropic.com`, `https://platform.claude.com/docs`)**:
   - Hỗ trợ streaming và native Structured Outputs (`output_config.format` constrained decoding).
   - Dòng model tham chiếu đã xác minh: `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5` (1M context, 128K max output).
4. **Google Gemini (`https://ai.google.dev/gemini-api/docs`)**:
   - Hỗ trợ streaming và Structured Outputs (`response_mime_type: "application/json"` + `response_schema`).
   - Dòng model tham chiếu đã xác minh: `gemini-2.5-flash` (1M+ context), `gemini-3.1-pro` (1M–2M context).

---

## 2. Tách biệt Provider Capabilities vs Model Capabilities

- **Provider Capabilities** (mức nhà cung cấp): Hỗ trợ streaming transport, hỗ trợ native JSON Schema mode, cơ chế xác thực (server-only env key), và chính sách `isConfigured` ở runtime.
- **Model Capabilities** (mức từng model): `supportsStreaming`, `supportsStructuredOutput`, `supportsReasoning`, `maxContextTokens`, `maxOutputTokens`, và `lifecycleStatus` (`active` | `deprecated` | `sunset`). Một provider có thể hỗ trợ structured output nhưng một model cụ thể thuộc provider đó có thể không hỗ trợ — hệ thống luôn kiểm tra **cả hai** trước khi thực thi.
