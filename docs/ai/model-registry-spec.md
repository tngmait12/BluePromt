# Model Registry Specification — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày kiểm chứng**: 2026-12-01
- **Quy tắc**: Mọi `modelId`, `contextWindow` và `maxOutputTokens` chỉ ghi nhận từ tài liệu chính thức đã kiểm tra; các model cụ thể sẽ được đồng bộ/xác minh lại khi seed database.

---

## 1. Cấu trúc bản ghi Model Registry (`ModelRegistryEntry`)

```typescript
export type ModelLifecycleStatus = 'active' | 'deprecated' | 'sunset';

export interface ModelRegistryEntry {
  provider: 'openai' | 'anthropic' | 'google';
  modelId: string;
  displayName: string;
  lifecycleStatus: ModelLifecycleStatus;
  capabilities: {
    supportsStreaming: boolean;
    supportsStructuredOutput: boolean;
    supportsReasoning: boolean;
  };
  limits: {
    maxContextTokens: number;
    maxOutputTokens: number;
  };
  recommendedFor: Array<'fast_tasks' | 'general' | 'deep_reasoning' | 'long_context'>;
  verifiedSourceUrl: string;
  verifiedAt: string; // ISO date
}
```

---

## 2. Danh mục Model Tham chiếu Đã xác minh (`2026-12-01`)

| Provider | Model / Dòng Model | Lifecycle | Max Context Tokens | Max Output Tokens | Nguồn chính thức |
| --- | --- | --- | --- | --- | --- |
| **OpenAI** | `gpt-4o` (dòng GPT-4o / 4.1) | `active` | `128,000` | `16,384` | `platform.openai.com/docs/models` |
| **OpenAI** | Dòng `gpt-5.2` / `gpt-5.1` | `active` | `400,000` | `128,000` | `platform.openai.com/docs/models` |
| **OpenAI** | Dòng `gpt-6` (ví dụ `gpt-6.2`) *(cần xác minh exact API slug khi seed)* | `active` | `1,050,000` | `128,000` | `platform.openai.com/docs/models` |
| **Anthropic** | `claude-haiku-5-5` | `active` | `1,000,000` | `128,000` | `docs.anthropic.com` / `claude.com` |
| **Anthropic** | `claude-sonnet-5-5` | `active` | `1,000,000` | `128,000` | `docs.anthropic.com` / `claude.com` |
| **Anthropic** | `claude-opus-5-5` | `active` | `1,000,000` | `128,000` | `docs.anthropic.com` / `claude.com` |
| **Google** | `gemini-2.5-flash` | `active` | `1,000,000+` | Theo model spec | `ai.google.dev/gemini-api/docs` |
| **Google** | `gemini-3.1-pro` / Gemini 4 series | `active` | `1,000,000` – `2,000,000` | Chia sẻ budget với thinking/input | `ai.google.dev/gemini-api/docs` |

---

## 3. Chính sách Lifecycle & Bảo trì Registry

1. **Không hardcode model string rải rác trong code**: Mọi UI dropdown và backend task router đều đọc từ bảng `ai_models` (kết hợp `ai_model_capabilities`).
2. **Xử lý Deprecation**: Khi một model chuyển sang `deprecated`, ẩn khỏi danh sách tạo mới nhưng **giữ nguyên bản ghi** để `prompt_executions` cũ vẫn truy xuất được FK `ai_model_id`.
3. **Xác minh trước Seed**: Tại bước triển khai seed script, kiểm tra lại exact `modelId` khả dụng cho API key thực tế của dự án (tránh dùng preview/beta slug cho default path).
