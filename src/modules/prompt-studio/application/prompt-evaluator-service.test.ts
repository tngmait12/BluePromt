import { describe, expect, it, vi } from 'vitest';
import type { AIProviderPort } from '@/modules/ai-execution/domain/provider-port';
import { PromptEvaluatorService } from './prompt-evaluator-service';

const ALL_7_DIMENSIONS = [
  'clarity',
  'context_sufficiency',
  'completeness',
  'consistency',
  'constraints',
  'output_definition',
  'testability',
] as const;

describe('PromptEvaluatorService', () => {
  it('evaluates all 7 dimensions with evidence, severity, actionable suggestions, and non-absolute disclaimer', async () => {
    const generateStructured = vi.fn().mockResolvedValue({
      data: {
        overallScore: 76,
        disclaimer: 'Ignored AI disclaimer',
        summary: 'Prompt rõ mục tiêu nhưng thiếu ràng buộc độ dài.',
        dimensions: ALL_7_DIMENSIONS.map((dimension) => ({
          dimension,
          score: 75,
          severity: 'medium' as const,
          evidence: `Evidence for ${dimension}`,
          reason: `Reason for ${dimension}`,
          actionableSuggestions: [`Improve ${dimension}`],
        })),
      },
      usage: { inputTokens: 120, outputTokens: 200, totalTokens: 320 },
      latencyMs: 410,
    });

    const mockProvider: AIProviderPort = {
      discoverCapabilities: () => null,
      generateStructured,
    };

    const service = new PromptEvaluatorService(mockProvider);
    const res = await service.evaluatePrompt('user-1', {
      content: 'Viết email giới thiệu sản phẩm cho {{customer_name}}.',
      taskType: 'writing',
      outputLanguage: 'vi',
    });

    expect(res.taskId).toBe('prompt_evaluation');
    expect(res.evaluation.dimensions).toHaveLength(7);
    expect(res.evaluation.disclaimer).toContain('không phải thước đo khách quan tuyệt đối');
    expect(res.evaluation.dimensions[0]?.evidence).toBeTruthy();
    expect(res.evaluation.dimensions[0]?.actionableSuggestions.length).toBeGreaterThan(0);
  });
});
