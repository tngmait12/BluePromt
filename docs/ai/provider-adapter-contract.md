# Provider Adapter Contract — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [ai-platform-architecture.md](file:///d:/Project/BluePromt/docs/ai/ai-platform-architecture.md), [normalized-schemas.md](file:///d:/Project/BluePromt/docs/ai/normalized-schemas.md)

---

## 1. Mục tiêu và Phạm vi

Định nghĩa interface TypeScript thống nhất (`AIProviderPort`) giữa tầng Application/Domain và Infrastructure Adapters cho 4 năng lực: `generateText`, `streamText`, `generateStructured`, và `discoverCapabilities`. Chỉ đưa interface minh họa, không triển khai code provider.

---

## 2. TypeScript Interface Minh họa (`AIProviderPort`)

```typescript
import type { z } from 'zod/v4';

export type AIProviderSlug = 'openai' | 'anthropic' | 'google';

export interface ModelCapabilities {
  supportsStreaming: boolean;
  supportsStructuredOutput: boolean;
  supportsReasoning: boolean;
  maxContextTokens: number;
  maxOutputTokens: number;
}

export interface NormalizedAIUsage {
  inputTokens: number;
  outputTokens: number;
  reasoningTokens?: number;
  totalTokens: number;
}

export interface NormalizedAIError {
  code:
    | 'PROVIDER_AUTH_ERROR'
    | 'PROVIDER_RATE_LIMIT'
    | 'PROVIDER_TIMEOUT'
    | 'PROVIDER_UNAVAILABLE'
    | 'CONTEXT_LENGTH_EXCEEDED'
    | 'MODEL_CAPABILITY_MISMATCH'
    | 'INVALID_AI_STRUCTURED_OUTPUT'
    | 'CONTENT_FILTERED'
    | 'UNKNOWN_PROVIDER_ERROR';
  provider: AIProviderSlug;
  httpStatus?: number;
  retryable: boolean;
  userMessage: string;
  internalCode?: string;
}

export interface AIGenerateRequest {
  requestId: string;
  provider: AIProviderSlug;
  modelId: string;
  systemInstruction: string;
  userContent: string; // Untrusted data isolated by caller
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
}

export interface AIGenerateTextResult {
  text: string;
  finishReason: 'stop' | 'length' | 'content-filter' | 'cancelled' | 'other';
  usage: NormalizedAIUsage;
  latencyMs: number;
}

export interface AIStructuredRequest<TSchema extends z.ZodType>
  extends AIGenerateRequest {
  outputSchema: TSchema;
  schemaName: string;
}

export interface AIStructuredResult<TData> {
  data: TData;
  finishReason: AIGenerateTextResult['finishReason'];
  usage: NormalizedAIUsage;
  latencyMs: number;
}

export interface AIStreamChunk {
  type: 'text-delta' | 'finish' | 'error';
  textDelta?: string;
  result?: AIGenerateTextResult;
  error?: NormalizedAIError;
}

export interface AIProviderPort {
  readonly provider: AIProviderSlug;

  /**
   * Khám phá năng lực của model từ Registry / Provider metadata.
   */
  discoverCapabilities(modelId: string): Promise<ModelCapabilities | null>;

  /**
   * Sinh văn bản đồng bộ (non-streaming).
   */
  generateText(request: AIGenerateRequest): Promise<AIGenerateTextResult>;

  /**
   * Sinh văn bản dạng stream (hỗ trợ AbortSignal để Cancel).
   */
  streamText(request: AIGenerateRequest): AsyncIterable<AIStreamChunk>;

  /**
   * Sinh dữ liệu có cấu trúc, tự động chuyển schema và validate lần cuối bằng Zod.
   */
  generateStructured<TSchema extends z.ZodType>(
    request: AIStructuredRequest<TSchema>,
  ): Promise<AIStructuredResult<z.infer<TSchema>>>;
}
```

---

## 3. Quy tắc Bắt buộc cho mọi Adapter Implementation

1. **Không rò rỉ SDK types ra ngoài**: Application layer chỉ nhận `AIGenerateTextResult`, `AIStructuredResult`, `AIStreamChunk`, và `NormalizedAIError`.
2. **Hỗ trợ Cancel (`AbortSignal`)**: Khi client ngắt kết nối (`FLOW-F`), `streamText` phải chuyển `abortSignal` xuống Vercel AI SDK để dừng tiêu thụ token sớm nhất có thể.
3. **Capability Pre-check**: Trước khi gọi `streamText` hoặc `generateStructured`, đối chiếu `discoverCapabilities(modelId)`; nếu không hỗ trợ, ném `MODEL_CAPABILITY_MISMATCH` ngay lập tức (không tốn API call).
4. **Error Redaction**: Catch mọi exception từ SDK, chuẩn hóa thành `NormalizedAIError` và loại bỏ mọi chuỗi API key/Bearer token khỏi thông điệp log.
