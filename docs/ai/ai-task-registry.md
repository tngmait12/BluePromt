# AI Task Registry — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md), [normalized-schemas.md](file:///d:/Project/BluePromt/docs/ai/normalized-schemas.md)

---

## 1. Cấu trúc Schema-driven Task Definition

```typescript
export type AITaskId =
  | 'requirement_extraction'
  | 'ambiguity_detection'
  | 'conflict_detection'
  | 'suggestion_generation'
  | 'prompt_optimization'
  | 'prompt_evaluation'
  | 'product_spec_generation'
  | 'technical_spec_generation'
  | 'roadmap_generation'
  | 'phase_prompt_generation'
  | 'prompt_execution';

export interface AITaskDefinition<TInput, TOutput> {
  taskId: AITaskId;
  templateVersion: string; // e.g. "1.0.0"
  executionMode: 'structured' | 'text_or_stream';
  systemInstruction: string;
  inputSchemaName: string;
  outputSchemaName: string;
  modelRequirements: {
    requireStructuredOutput: boolean;
    requireStreaming: boolean;
    minContextTokens: number;
    preferredTier: 'fast_tasks' | 'general' | 'deep_reasoning';
    defaultTemperature: number;
  };
  retryPolicy: {
    maxRetries: number;
    retryOnInvalidJson: boolean;
  };
  evaluatorCriteria: string[];
}
```

---

## 2. Đặc tả 11 AI Tasks tối thiểu

| `taskId` | Template Ver | Input Schema | Output Schema | Model Requirements | Retry Policy | Evaluator Criteria |
| --- | --- | --- | --- | --- | --- | --- |
| `requirement_extraction` | `1.0.0` | `RequirementExtractionInputSchema` (`projectBrief`, `locale`) | `RequirementExtractionOutputSchema` (`requirements[]` với `code`, `title`, `description`, `priority`) | Structured: `true`, Tier: `general`, Temp: `0.2` | `maxRetries: 2`, retry on invalid JSON: `true` | Không bịa tính năng ngoài brief; phân loại MoSCoW hợp lý; code duy nhất. |
| `ambiguity_detection` | `1.0.0` | `AmbiguityDetectionInputSchema` (`text`, `domainType`) | `AmbiguityDetectionOutputSchema` (`ambiguities[]`, `missingInfo[]`, `severity`) | Structured: `true`, Tier: `fast_tasks`, Temp: `0.2` | `maxRetries: 2`, retry on invalid JSON: `true` | Chỉ đúng đoạn mơ hồ; giải thích rõ lý do thiếu định lượng/ngữ cảnh. |
| `conflict_detection` *(V1.1)* | `1.0.0` | `ConflictDetectionInputSchema` (`requirements[]`, `decisions[]`) | `ConflictDetectionOutputSchema` (`conflicts[]` gồm `itemIds[]`, `nature`, `resolutionOptions[]`) | Structured: `true`, Tier: `deep_reasoning`, Temp: `0.1` | `maxRetries: 1`, retry on invalid JSON: `true` | Xác định đúng cặp mâu thuẫn logic; không báo giả (false positive). |
| `suggestion_generation` | `1.0.0` | `SuggestionGenerationInputSchema` (`ambiguities[]`, `missingInfo[]`, `contextSummary`) | `SuggestionGenerationOutputSchema` (`questions[]` với `question`, `reason`, `options[]`, `defaultOption`) | Structured: `true`, Tier: `general`, Temp: `0.3` | `maxRetries: 2`, retry on invalid JSON: `true` | Câu hỏi rõ ràng cho cả general user; có đề xuất mặc định hợp lý. |
| `prompt_optimization` | `1.0.0` | `PromptOptimizationInputSchema` (`rawPrompt`, `taskType`, `clarifications[]`, `experienceMode`) | `PromptOptimizationOutputSchema` (`title`, `optimizedPrompt`, `systemPrompt`, `variables[]`, `changeNotes[]`) | Structured: `true`, Tier: `general`, Temp: `0.3` | `maxRetries: 2`, retry on invalid JSON: `true` | Bảo toàn ý định gốc; biến đúng cú pháp `^[a-zA-Z_][a-zA-Z0-9_]*$`. |
| `prompt_evaluation` | `1.0.0` | `PromptEvaluationInputSchema` (`promptContent`, `taskType`) | `PromptEvaluationOutputSchema` (`overallScore` 0–100, `dimensions[]`, `weaknesses[]`) | Structured: `true`, Tier: `fast_tasks`, Temp: `0.1` | `maxRetries: 2`, retry on invalid JSON: `true` | Điểm số nhất quán với nhận xét; không vượt thang 0–100. |
| `product_spec_generation` | `1.0.0` | `ProductSpecInputSchema` (`brief`, `requirements[]`, `confirmedDecisions[]`, `assumedDecisions[]`, `pendingQuestions[]`) | `ProductSpecOutputSchema` (`prdMarkdown`, `openQuestionsSection`) | Structured: `true`, Tier: `deep_reasoning`, MinContext: `32000`, Temp: `0.2` | `maxRetries: 1`, retry on invalid JSON: `true` | **Bắt buộc** phân biệt `Confirmed` vs `Assumed`/`Pending`; không tự khẳng định mục chưa chốt. |
| `technical_spec_generation` *(V1.1)* | `1.0.0` | `TechnicalSpecInputSchema` (`prdMarkdown`, `constraints`, `confirmedDecisions[]`) | `TechnicalSpecOutputSchema` (`techSpecMarkdown`, `unverifiedAssumptions[]`) | Structured: `true`, Tier: `deep_reasoning`, MinContext: `64000`, Temp: `0.2` | `maxRetries: 1`, retry on invalid JSON: `true` | Gắn cờ mọi API/package chưa có nguồn xác thực vào `unverifiedAssumptions[]`. |
| `roadmap_generation` *(V1.1)* | `1.0.0` | `RoadmapInputSchema` (`prdMarkdown`, `techSpecMarkdown`, `constraints`) | `RoadmapOutputSchema` (`phases[]` với `order`, `title`, `goal`, `dependsOnOrders[]`, `dodCriteria[]`) | Structured: `true`, Tier: `deep_reasoning`, Temp: `0.2` | `maxRetries: 1`, retry on invalid JSON: `true` | Đồ thị `dependsOnOrders` phải là DAG hợp lệ (kiểm tra lại ở domain). |
| `phase_prompt_generation` *(V1.1)* | `1.0.0` | `PhasePromptInputSchema` (`phase`, `contextSnapshotPayload`) | `PhasePromptOutputSchema` (`promptTitle`, `promptContent`, `variables[]`, `expectedDeliverables[]`) | Structured: `true`, Tier: `general`, Temp: `0.3` | `maxRetries: 2`, retry on invalid JSON: `true` | Nhúng đủ goal, context snapshot, constraints và DoD của phase. |
| `prompt_execution` | `1.0.0` | `PromptExecutionInputSchema` (`promptVersionContent`, `systemPrompt`, `variables`, `contextSnapshotPayload?`) | `TextStream` hoặc `TextResult` (tự do theo nội dung prompt của user) | Streaming: `true` (fallback text), Structured: `false`, Temp: theo cấu hình version | `maxRetries: 0` tự động (chỉ retry thủ công bởi user để tránh nhân đôi chi phí) | Cô lập `variables` như untrusted data; ghi đủ `usage` & `latencyMs`. |
