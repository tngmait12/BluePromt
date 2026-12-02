import { randomUUID } from 'node:crypto';
import type { AIProviderPort } from '@/modules/ai-execution/domain/provider-port';
import {
  buildIsolatedUserPayload,
  getAITaskDefinition,
} from '@/modules/ai-execution/domain/task-registry';
import { AppError } from '@/shared/errors/app-error';
import {
  PromptEvaluationOutputSchema,
  PromptEvaluationRequestSchema,
  type PromptEvaluationOutput,
} from '../domain/lifecycle-schemas';

const DEFAULT_DISCLAIMER_VI =
  'Lưu ý: Điểm đánh giá chỉ mang tính hướng dẫn heuristic dựa trên rubric, không phải thước đo khách quan tuyệt đối.';
const DEFAULT_DISCLAIMER_EN =
  'Note: Evaluation scores are heuristic rubric guidance only, not an absolute objective measure.';

export class PromptEvaluatorService {
  constructor(private readonly aiProvider: AIProviderPort) {}

  public async evaluatePrompt(
    _actorUserId: string,
    rawInput: unknown,
  ): Promise<{
    evaluation: PromptEvaluationOutput;
    taskId: 'prompt_evaluation';
    templateVersion: string;
  }> {
    const parsed = PromptEvaluationRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Invalid prompt evaluation request.',
        statusCode: 400,
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          issue: issue.message,
        })),
      });
    }

    const task = getAITaskDefinition('prompt_evaluation');
    const provider = parsed.data.provider ?? task.defaultProvider;
    const modelId = parsed.data.modelId ?? task.defaultModelId;

    const result = await this.aiProvider.generateStructured({
      requestId: randomUUID(),
      provider,
      modelId,
      systemInstruction: task.systemInstruction,
      userContent: buildIsolatedUserPayload({
        content: parsed.data.content,
        taskType: parsed.data.taskType,
        outputLanguage: parsed.data.outputLanguage,
      }),
      outputSchema: PromptEvaluationOutputSchema,
      temperature: task.defaultTemperature,
      maxOutputTokens: task.maxOutputTokens,
    });

    const disclaimer =
      parsed.data.outputLanguage === 'en' ? DEFAULT_DISCLAIMER_EN : DEFAULT_DISCLAIMER_VI;

    return {
      evaluation: {
        ...result.data,
        disclaimer,
      },
      taskId: 'prompt_evaluation',
      templateVersion: task.templateVersion,
    };
  }
}
