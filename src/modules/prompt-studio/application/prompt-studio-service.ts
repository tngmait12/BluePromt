import { randomUUID } from 'node:crypto';
import type { z } from 'zod/v4';
import type {
  AIProviderPort,
  AIProviderSlug,
  NormalizedAIUsage,
} from '@/modules/ai-execution/domain/provider-port';
import {
  buildIsolatedUserPayload,
  getAITaskDefinition,
  type StudioAITaskId,
} from '@/modules/ai-execution/domain/task-registry';
import { AppError } from '@/shared/errors/app-error';
import type {
  PromptRepositoryPort,
  SavedPromptVersionRecord,
} from '../domain/prompt-repository-port';
import {
  extractTemplateVariables,
  GenerateFinalPromptOutputSchema,
  GenerateFinalPromptRequestSchema,
  PromptAnalysisOutputSchema,
  PromptAnalysisRequestSchema,
  SavePromptVersionRequestSchema,
  type GenerateFinalPromptOutput,
  type PromptAnalysisOutput,
} from '../domain/schemas';

export interface StudioTaskMetadata {
  taskId: StudioAITaskId;
  templateVersion: string;
  provider: AIProviderSlug;
  modelId: string;
  usage: NormalizedAIUsage;
  latencyMs: number;
}

function toValidationAppError(error: z.ZodError, message: string): AppError {
  return new AppError({
    code: 'VALIDATION_ERROR',
    message,
    statusCode: 400,
    details: error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      issue: issue.message,
    })),
  });
}

export class PromptStudioService {
  constructor(
    private readonly aiProvider: AIProviderPort,
    private readonly promptRepo?: PromptRepositoryPort,
  ) {}

  private async runStructuredWithRetry<TSchema extends z.ZodType>(params: {
    taskId: StudioAITaskId;
    provider?: AIProviderSlug;
    modelId?: string;
    userPayload: Record<string, unknown>;
    outputSchema: TSchema;
  }): Promise<{
    data: z.infer<TSchema>;
    metadata: StudioTaskMetadata;
  }> {
    const task = getAITaskDefinition(params.taskId);
    const provider = params.provider ?? task.defaultProvider;
    const modelId = params.modelId ?? task.defaultModelId;
    const userContent = buildIsolatedUserPayload(params.userPayload);

    let lastError: unknown;
    for (let attempt = 0; attempt <= task.maxRetries; attempt++) {
      try {
        const result = await this.aiProvider.generateStructured({
          requestId: randomUUID(),
          provider,
          modelId,
          systemInstruction: task.systemInstruction,
          userContent,
          outputSchema: params.outputSchema,
          temperature: task.defaultTemperature,
          maxOutputTokens: task.maxOutputTokens,
        });

        return {
          data: result.data,
          metadata: {
            taskId: task.taskId,
            templateVersion: task.templateVersion,
            provider,
            modelId,
            usage: result.usage,
            latencyMs: result.latencyMs,
          },
        };
      } catch (error) {
        lastError = error;
        const isRetryable =
          error instanceof AppError &&
          error.retryable &&
          (error.code === 'INVALID_AI_STRUCTURED_OUTPUT' ||
            error.code === 'PROVIDER_UNAVAILABLE');

        if (!isRetryable || attempt === task.maxRetries) {
          throw error;
        }
      }
    }

    throw lastError;
  }

  public async analyzeRequest(
    _actorUserId: string,
    rawInput: unknown,
  ): Promise<{
    analysis: PromptAnalysisOutput;
    metadata: StudioTaskMetadata;
  }> {
    const parsed = PromptAnalysisRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw toValidationAppError(parsed.error, 'Invalid prompt analysis request.');
    }

    const { data, metadata } = await this.runStructuredWithRetry({
      taskId: 'prompt_analysis',
      provider: parsed.data.provider,
      modelId: parsed.data.modelId,
      userPayload: {
        rawInput: parsed.data.rawInput,
        mode: parsed.data.mode,
        outputLanguage: parsed.data.outputLanguage,
        detailLevel: parsed.data.detailLevel,
        requestedTaskType: parsed.data.taskType,
      },
      outputSchema: PromptAnalysisOutputSchema,
    });

    // Enforce BR-001: assumptions returned by AI are strictly 'Assumed'
    const normalizedAnalysis: PromptAnalysisOutput = {
      ...data,
      assumptions: data.assumptions.map((item) => ({
        ...item,
        status: 'Assumed',
      })),
    };

    return { analysis: normalizedAnalysis, metadata };
  }

  public async generateFinalPrompt(
    _actorUserId: string,
    rawInput: unknown,
  ): Promise<{
    generated: GenerateFinalPromptOutput;
    metadata: StudioTaskMetadata;
  }> {
    const parsed = GenerateFinalPromptRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw toValidationAppError(parsed.error, 'Invalid prompt generation request.');
    }

    const { data, metadata } = await this.runStructuredWithRetry({
      taskId: 'prompt_optimization',
      provider: parsed.data.provider,
      modelId: parsed.data.modelId,
      userPayload: {
        title: parsed.data.title,
        taskType: parsed.data.taskType,
        mode: parsed.data.mode,
        outputLanguage: parsed.data.outputLanguage,
        detailLevel: parsed.data.detailLevel,
        objective: parsed.data.objective,
        context: parsed.data.context,
        input: parsed.data.input,
        task: parsed.data.task,
        constraints: parsed.data.constraints,
        expectedOutput: parsed.data.expectedOutput,
        assumptions: parsed.data.assumptions,
        variables: parsed.data.variables,
      },
      outputSchema: GenerateFinalPromptOutputSchema,
    });

    // Ensure every {{placeholder}} present in finalPrompt is represented in variables[]
    const detectedNames = extractTemplateVariables(data.finalPrompt);
    const variableMap = new Map(data.variables.map((v) => [v.name, v]));
    for (const name of detectedNames) {
      if (!variableMap.has(name)) {
        variableMap.set(name, {
          name,
          description: `Input value for ${name}`,
          required: true,
        });
      }
    }

    return {
      generated: {
        ...data,
        systemPrompt: parsed.data.mode === 'general' ? null : data.systemPrompt,
        variables: Array.from(variableMap.values()),
      },
      metadata,
    };
  }

  public async saveVersion(
    actorUserId: string,
    rawInput: unknown,
  ): Promise<SavedPromptVersionRecord> {
    if (!this.promptRepo) {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        message: 'Prompt repository is not configured.',
        statusCode: 500,
      });
    }

    const parsed = SavePromptVersionRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw toValidationAppError(parsed.error, 'Invalid prompt save payload.');
    }

    return this.promptRepo.saveNewVersion(actorUserId, parsed.data);
  }
}
