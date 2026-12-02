# Normalized Schemas — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [provider-adapter-contract.md](file:///d:/Project/BluePromt/docs/ai/provider-adapter-contract.md), [ai-task-registry.md](file:///d:/Project/BluePromt/docs/ai/ai-task-registry.md)

---

## 1. Quy ước Schema Chuẩn hóa (Zod v4)

1. Dùng `z.object(...)` tường minh, tránh `z.record()` hoặc union lồng sâu không tương thích với OpenAI `strict: true` JSON Schema.
2. Đặt `.describe()` ở **cuối chuỗi** method (ví dụ `z.string().min(1).describe('...')`) để Vercel AI SDK v7 và provider không làm rơi metadata mô tả field.
3. Mọi schema output phải được parse bằng `schema.safeParse()` ở server trước khi trả về cho Application/DB.

---

## 2. TypeScript / Zod Schemas Minh họa

```typescript
import { z } from 'zod/v4';

export const NormalizedUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  reasoningTokens: z.number().int().nonnegative().optional(),
  totalTokens: z.number().int().nonnegative(),
});

export const PromptVariableSchema = z.object({
  name: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .max(64)
    .describe('Identifier of template variable'),
  description: z.string().max(240).describe('Human-readable hint for the variable'),
  required: z.boolean().describe('Whether the variable must be provided before execution'),
});

export const PromptOptimizationOutputSchema = z.object({
  title: z.string().min(1).max(120),
  systemPrompt: z.string().max(4000).nullable(),
  optimizedPrompt: z.string().min(1).max(20000),
  variables: z.array(PromptVariableSchema),
  changeNotes: z.array(z.string().max(300)).max(10),
});

export const AmbiguityDetectionOutputSchema = z.object({
  overallClarityScore: z.number().min(0).max(100),
  ambiguities: z.array(
    z.object({
      excerpt: z.string().max(500),
      reason: z.string().max(500),
      severity: z.enum(['low', 'medium', 'high']),
    }),
  ),
  missingInformation: z.array(
    z.object({
      topic: z.string().max(120),
      impact: z.string().max(400),
      severity: z.enum(['low', 'medium', 'high']),
    }),
  ),
});

export const RequirementExtractionOutputSchema = z.object({
  requirements: z.array(
    z.object({
      code: z.string().regex(/^REQ-[0-9]{3}$/),
      title: z.string().min(1).max(150),
      description: z.string().min(1).max(1000),
      priority: z.enum(['must', 'should', 'could', 'wont']),
    }),
  ),
});
```

---

## 3. Normalized Request & Response Envelope (Internal API)

- **Request Envelope**: `{ requestId, actorUserId, taskId, provider, modelId, payload, idempotencyKey? }`
- **Success Envelope**: `{ ok: true, requestId, data, usage: NormalizedAIUsage, latencyMs }`
- **Error Envelope**: `{ ok: false, requestId, error: NormalizedAIError }` (tuyệt đối không kèm stack trace hoặc raw vendor headers).
