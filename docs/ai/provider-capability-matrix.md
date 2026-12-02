# Provider Capability Matrix — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày kiểm chứng**: 2026-12-01
- **Lưu ý**: Không giả định mọi model đều hỗ trợ cùng tính năng; kiểm tra capability thực tế theo từng `model_id` trong Model Registry.

---

## 1. So sánh Năng lực theo Provider (Đã xác minh `2026-12-01`)

| Năng lực | OpenAI (`@ai-sdk/openai`) | Anthropic (`@ai-sdk/anthropic`) | Google Gemini (`@ai-sdk/google`) | Nguồn & Ghi chú |
| --- | --- | --- | --- | --- |
| **Text Generation & Streaming** | Có (Chat Completions & `/v1/responses` SSE) | Có (Messages API streaming) | Có (`generateContent` streaming) | `platform.openai.com`, `docs.anthropic.com`, `ai.google.dev` |
| **Native Structured Outputs** | Có (`json_schema` với `strict: true`) | Có (`output_config.format` constrained decoding) | Có (`response_mime_type: application/json` + `response_schema`) | Hỗ trợ qua Vercel AI SDK `Output.object({ schema })` (`ai-sdk.dev`) |
| **Schema Keyword Constraints** | Strict mode yêu cầu `additionalProperties: false` & mọi field trong `required` | Hỗ trợ JSON Schema qua constrained decoding (kiểm tra giới hạn beta/version headers nếu dùng trực tiếp) | Hỗ trợ `anyOf`, `$ref`, `minimum`/`maximum`, `prefixItems`, giữ thứ tự key | Tránh dùng `z.record()` hoặc union quá phức tạp cho schema cốt lõi để tương thích chéo cả 3 hãng |
| **Reasoning / Thinking Tokens** | Có trên dòng reasoning (ví dụ `o1`); reasoning tokens tính vào output budget | Có trên các dòng Claude hỗ trợ extended thinking | Có trên Gemini thế hệ mới (dynamic thinking budget chia sẻ context window) | Cần cấu hình `maxOutputTokens` đủ lớn để không bị cắt cụt JSON |
| **Context Caching** | Prompt caching tự động/khai báo theo prefix | Prompt caching theo breakpoint | Context caching cho ngữ cảnh tĩnh lớn | Xem xét tối ưu chi phí ở V1.1 khi truyền `ContextSnapshot` lớn |

---

## 2. Quy tắc Routing & Fallback theo Capability

1. **Tác vụ yêu cầu Structured Output** (`requirement_extraction`, `ambiguity_detection`, `prompt_optimization`, ...):
   - Chỉ cho phép chọn model có `supportsStructuredOutput === true`.
   - Nếu user chọn model không hỗ trợ structured output trong `prompt_execution` không cần schema -> chạy bình thường; nếu task bắt buộc JSON schema -> chặn với `MODEL_CAPABILITY_MISMATCH`.
2. **Tác vụ cần Streaming** (`prompt_execution`):
   - Nếu `supportsStreaming === true` -> dùng `streamText`.
   - Nếu `supportsStreaming === false` -> fallback tự động sang `generateText` và trả kết quả một lần.
3. **Ngân sách Context**:
   - Trước khi gửi, kiểm tra `estimatedInputTokens + reservedOutputTokens <= model.maxContextTokens`.
