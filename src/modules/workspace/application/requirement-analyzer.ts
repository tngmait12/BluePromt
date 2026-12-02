import { randomUUID } from 'node:crypto';
import { z } from 'zod/v4';
import type { AIProviderPort } from '@/modules/ai-execution/domain/provider-port';
import {
  buildIsolatedUserPayload,
  getAITaskDefinition,
  type WorkspaceAITaskId,
} from '@/modules/ai-execution/domain/task-registry';
import { AppError } from '@/shared/errors/app-error';
import {
  ambiguityDetectionInputSchema,
  ambiguityDetectionOutputSchema,
  conflictDetectionInputSchema,
  conflictDetectionOutputSchema,
  issueImportance,
  requirementExtractionInputSchema,
  requirementExtractionOutputSchema,
  suggestionGenerationInputSchema,
  suggestionGenerationOutputSchema,
} from '../domain/analysis-schemas';
import type { AnalysisIssue, ExtractedRequirement } from '../domain/analysis-schemas';
import type { AnalysisDraft, AnalysisTaskMetadata } from '../domain/workspace-model';
import { parseWorkspaceInput } from '../domain/workspace-contract';

function malformedOutput() {
  return new AppError({
    code: 'INVALID_AI_STRUCTURED_OUTPUT',
    statusCode: 502,
    retryable: true,
    message: 'Kết quả AI thiếu dữ liệu hoặc tham chiếu không hợp lệ. Hãy thử phân tích lại.',
  });
}

function malformed(): never {
  throw malformedOutput();
}

function unique(values: string[]) {
  return new Set(values).size === values.length;
}

function validateEvidence(brief: string, evidence: string[]) {
  if (evidence.some((quote) => !brief.includes(quote)) || !unique(evidence)) malformed();
}

export class RequirementAnalyzer {
  constructor(private readonly provider: AIProviderPort) {}

  private async run<T extends z.ZodType>(
    id: WorkspaceAITaskId,
    input: Record<string, unknown>,
    schema: T,
    signal: AbortSignal,
    validate: (data: z.output<T>) => void,
  ) {
    const task = getAITaskDefinition(id);
    const metadata: AnalysisTaskMetadata = {
      taskId: id,
      templateVersion: task.templateVersion,
      provider: task.defaultProvider,
      modelId: task.defaultModelId,
    };
    const userContent = buildIsolatedUserPayload(input);
    for (let attempt = 0; ; attempt++) {
      if (signal.aborted) {
        throw new AppError({
          code: 'PROVIDER_TIMEOUT',
          statusCode: 504,
          retryable: true,
          message: 'Phân tích đã hết thời gian.',
        });
      }
      try {
        const result = await this.provider.generateStructured({
          requestId: randomUUID(),
          provider: task.defaultProvider,
          modelId: task.defaultModelId,
          systemInstruction: task.systemInstruction,
          userContent,
          outputSchema: schema,
          temperature: task.defaultTemperature,
          maxOutputTokens: task.maxOutputTokens,
          abortSignal: signal,
        });
        const parsed = schema.safeParse(result.data);
        if (!parsed.success) malformed();
        validate(parsed.data);
        return { data: parsed.data, metadata };
      } catch (cause) {
        const error = cause instanceof z.ZodError ? malformedOutput() : cause;
        const retryable =
          error instanceof AppError &&
          error.retryable &&
          ['PROVIDER_UNAVAILABLE', 'INVALID_AI_STRUCTURED_OUTPUT'].includes(error.code);
        if (!retryable || signal.aborted || attempt >= task.maxRetries) throw error;
      }
    }
  }

  async analyze(input: unknown, callerSignal?: AbortSignal): Promise<AnalysisDraft> {
    const brief = parseWorkspaceInput(requirementExtractionInputSchema, input);
    const deadline = AbortSignal.timeout(55_000);
    const cancellation = new AbortController();
    const signal = AbortSignal.any([
      deadline,
      cancellation.signal,
      ...(callerSignal ? [callerSignal] : []),
    ]);
    try {
      return await this.analyzeBrief(brief, signal);
    } finally {
      cancellation.abort();
    }
  }

  private async analyzeBrief(
    brief: z.infer<typeof requirementExtractionInputSchema>,
    signal: AbortSignal,
  ): Promise<AnalysisDraft> {
    const extraction = await this.run(
      'requirement_extraction',
      brief,
      requirementExtractionOutputSchema,
      signal,
      ({ requirements }) => {
        if (!unique(requirements.map((item) => item.code))) malformed();
        for (const item of requirements) {
          if (item.evidence) validateEvidence(brief.projectBrief, [item.evidence]);
          else if (item.category !== 'assumption' && item.category !== 'unknown') malformed();
        }
      },
    );
    const { requirements } = extraction.data;
    const codes = new Set(requirements.map((item) => item.code));
    const validateFinding = (finding: { requirementCodes: string[]; evidence: string[] }) => {
      if (
        !unique(finding.requirementCodes) ||
        finding.requirementCodes.some((code) => !codes.has(code))
      )
        malformed();
      validateEvidence(brief.projectBrief, finding.evidence);
    };
    const [detection, conflicts] = await Promise.all([
      this.run(
        'ambiguity_detection',
        ambiguityDetectionInputSchema.parse({ ...brief, requirements }),
        ambiguityDetectionOutputSchema,
        signal,
        ({ findings }) => {
          for (const finding of findings) {
            validateFinding(finding);
            if (finding.kind !== 'missing_information' && !finding.evidence.length) malformed();
          }
        },
      ),
      this.run(
        'conflict_detection',
        conflictDetectionInputSchema.parse({ ...brief, requirements }),
        conflictDetectionOutputSchema,
        signal,
        ({ conflicts }) => {
          conflicts.forEach(validateFinding);
        },
      ),
    ]);

    const findings = [
      ...detection.data.findings,
      ...conflicts.data.conflicts.map((conflict) => ({ ...conflict, kind: 'conflict' as const })),
    ];
    if (
      !requirements.some((item) => item.category === 'goal') &&
      !findings.some((issue) => issue.importance === 'critical' && !issue.requirementCodes.length)
    ) {
      const vi = brief.locale === 'vi';
      findings.push({
        kind: 'missing_information',
        importance: 'critical',
        impact: 'scope',
        summary: vi ? 'Thiếu mục tiêu dự án' : 'Project goal is missing',
        reason: vi
          ? 'Cần xác định kết quả dự án phải đạt.'
          : 'The intended outcome needs to be decided.',
        requirementCodes: [],
        evidence: [],
      });
    }
    const issues: AnalysisIssue[] = findings
      .sort(
        (a, b) =>
          issueImportance.indexOf(a.importance) - issueImportance.indexOf(b.importance) ||
          Number(a.impact === 'other') - Number(b.impact === 'other'),
      )
      .map((issue, index) => ({ ...issue, code: `ISSUE-${index + 1}` }));
    const tasks = [extraction.metadata, detection.metadata, conflicts.metadata];
    const drafts = requirements.map((item: ExtractedRequirement) => ({
      ...item,
      review: 'pending' as const,
      requirementId: null,
    }));
    const actionable = issues.filter((issue) => issue.importance !== 'informational');
    if (!actionable.length) return { requirements: drafts, issues, tasks, questions: [] };

    const byCode = new Map(actionable.map((issue) => [issue.code, issue]));
    const isRequired = (codes: string[]) =>
      codes.some((code) => byCode.get(code)?.importance === 'critical');
    const suggestions = await this.run(
      'suggestion_generation',
      suggestionGenerationInputSchema.parse({ ...brief, issues: actionable }),
      suggestionGenerationOutputSchema,
      signal,
      ({ questions }) => {
        const covered = questions.flatMap((question) => question.issueCodes);
        if (
          !unique(covered) ||
          covered.some((code) => !byCode.has(code)) ||
          actionable.some(
            (issue) => issue.importance === 'critical' && !covered.includes(issue.code),
          )
        )
          malformed();
        for (const question of questions) {
          if (!unique(question.options.map((option) => option.text.toLowerCase()))) malformed();
          const required = isRequired(question.issueCodes);
          const index = question.defaultOption;
          if (required ? index !== null : index === null || index >= question.options.length)
            malformed();
        }
      },
    );
    const rank = new Map(actionable.map((issue, index) => [issue.code, index]));
    const questions = suggestions.data.questions
      .map((question) => ({ ...question, required: isRequired(question.issueCodes) }))
      .sort(
        (a, b) =>
          Math.min(...a.issueCodes.map((code) => rank.get(code)!)) -
          Math.min(...b.issueCodes.map((code) => rank.get(code)!)),
      );
    return { requirements: drafts, issues, questions, tasks: [...tasks, suggestions.metadata] };
  }
}
