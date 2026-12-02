import { z } from 'zod/v4';
import { AppError } from '@/shared/errors/app-error';
import { requirementFieldsSchema } from './analysis-schemas';
import { projectInputFields, projectStatuses } from './project-planner';
import { decisionStatuses } from './workspace-model';

export const projectCreateSchema = z.strictObject({
  name: projectInputFields.name,
  brief: projectInputFields.brief.optional(),
  briefDetails: projectInputFields.briefDetails.optional(),
});
export const projectPatchSchema = z.union([
  z.strictObject({ status: z.literal('archived') }),
  projectCreateSchema
    .partial()
    .extend({
      expectedRevision: z.number().int().positive(),
      expectedUpdatedAt: z.iso.datetime().optional(),
    })
    .refine(
      (value) =>
        value.name !== undefined || value.brief !== undefined || value.briefDetails !== undefined,
      'Provide project fields to update.',
    ),
]);
export const projectListStatusSchema = z.enum(projectStatuses).optional();

const decisionFields = z.strictObject({
  topic: z.string().trim().min(1).max(300),
  decisionText: z.string().trim().max(3000),
  status: z.enum(decisionStatuses),
  rationale: z.string().trim().max(1200).nullable(),
  impact: z.string().trim().max(1200).nullable(),
});
const changeReason = z.string().trim().max(600).optional();
export const decisionCreateSchema = decisionFields.extend({
  decisionText: decisionFields.shape.decisionText.default(''),
  status: decisionFields.shape.status.default('Pending'),
  rationale: decisionFields.shape.rationale.default(null),
  impact: decisionFields.shape.impact.default(null),
  changeReason,
});
export const decisionUpdateSchema = decisionFields
  .partial()
  .extend({
    changeReason,
    expectedUpdatedAt: z.iso.datetime().optional(),
  })
  .refine(
    (value) => Object.keys(decisionFields.shape).some((key) => key in value),
    'Provide decision fields to update.',
  );
export type DecisionCreate = z.infer<typeof decisionCreateSchema>;
export type DecisionUpdate = z.infer<typeof decisionUpdateSchema>;
export const extractRequestSchema = z.strictObject({
  locale: z.enum(['vi', 'en']).default('vi'),
  expectedRevision: z.number().int().positive().optional(),
});
export const reviewRequirementSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('accept'), requirement: requirementFieldsSchema }),
  z.strictObject({ action: z.literal('discard') }),
]);
export const answerRequestSchema = z
  .strictObject({
    resolutionStatus: z.enum(['Assumed', 'Confirmed', 'Rejected']),
    answerText: z.string().trim().max(1200).optional(),
    suggestionId: z.uuid().optional(),
    expectedAnswerId: z.uuid().nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.suggestionId && (value.answerText || value.resolutionStatus === 'Rejected')) {
      ctx.addIssue({
        code: 'custom',
        path: ['suggestionId'],
        message: 'Choose an option or enter an answer.',
      });
    }
    if (value.resolutionStatus === 'Confirmed' && !value.suggestionId && !value.answerText) {
      ctx.addIssue({
        code: 'custom',
        path: ['answerText'],
        message: 'A confirmed answer is required.',
      });
    }
  });
export const continueRequestSchema = z.strictObject({
  analysisId: z.uuid(),
  useDefaults: z.boolean(),
});
export const idSchema = z.uuid();
export const draftCodeSchema = z.string().regex(/^[A-Z][A-Z0-9-]{0,23}$/);

export function parseWorkspaceInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      message: 'Dữ liệu gửi lên chưa hợp lệ.',
      details: result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        issue: issue.message,
      })),
    });
  }
  return result.data;
}

export function workspaceNotFound(): never {
  throw new AppError({
    code: 'RESOURCE_NOT_FOUND',
    statusCode: 404,
    message: 'Không tìm thấy dữ liệu dự án.',
  });
}

export function workspaceConflict(message: string): never {
  throw new AppError({ code: 'CONFLICT_STATE', statusCode: 409, message });
}

export type AnswerRequest = z.infer<typeof answerRequestSchema>;
export type ReviewRequirement = z.infer<typeof reviewRequirementSchema>;
