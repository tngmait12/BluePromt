# Sprint 3 — Multi-Provider Layer Report

- **Ngày thực hiện**: 2026-12-02
- **Story liên kết**: `ST-301` (Provider Registry, Adapters, Capability Matrix & Error Normalization)
- **Tham chiếu**: [provider-implementation-notes.md](file:///d:/Project/BluePromt/docs/ai/provider-implementation-notes.md), [provider-adapter-contract.md](file:///d:/Project/BluePromt/docs/ai/provider-adapter-contract.md), [error-and-retry-policy.md](file:///d:/Project/BluePromt/docs/ai/error-and-retry-policy.md)

---

## 1. Thành phần đã triển khai

1. **Provider Registry & Model Catalog (`src/modules/ai-execution/domain/`)**:
   - `provider-registry.ts`: `PROVIDER_REGISTRY` cho `openai`, `anthropic`, `google`, tách biệt capability mức provider (`supportsStreamingTransport`, `supportsNativeJsonSchema`, `supportsAbortSignal`).
   - `model-catalog.ts`: `MODEL_CATALOG` với các model đã xác minh từ tài liệu chính thức (`gpt-4o`, `gpt-5.2`, `claude-haiku-5-5`, `claude-sonnet-5-5`, `gemini-2.5-flash`, `gemini-3.1-pro`) và `resolveEffectiveCapabilities` giao thoa capability giữa provider và model.
   - `provider-port.ts`: Interface thống nhất cho `discoverCapabilities`, `generateText`, `streamText`, `generateStructured`.
2. **Server-only Adapters, Streaming, Timeout & Error Classification (`src/modules/ai-execution/infrastructure/`)**:
   - `provider-factory.ts`: Nạp API key từ `env.server.ts` (`server-only`), không bao giờ lộ ra client/log/DB.
   - `error-classifier.ts`: Phân loại đầy đủ 10 nhóm lỗi (`authentication`, `permission`, `invalid_request`, `unsupported_capability`, `rate_limit`, `quota`, `provider_unavailable`, `timeout`, `malformed_output`, `unknown`), phân biệt rõ `retryable` vs non-retryable.
   - `vercel-ai-adapter.ts`: Hỗ trợ `generateText`, `streamText` (chuẩn hóa `fullStream` + `AbortSignal.any` kết hợp timeout & cancel), và `generateStructured` (`Output.object({ schema })` + Zod `safeParse()`).
   - `mock-provider-adapter.ts`: Mock adapter xác định cho unit/integration tests không cần network/key thật.
3. **Catalog API Routes**:
   - `GET /api/ai/providers` & `GET /api/ai/models` (yêu cầu session xác thực, không trả `secretEnvVarName` hay key).
4. **Tests**:
   - `error-classifier.test.ts`, `model-catalog.test.ts`, `mock-provider-adapter.test.ts`, `vercel-ai-adapter.test.ts`.
