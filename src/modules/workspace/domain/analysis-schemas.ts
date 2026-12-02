import { z } from 'zod/v4';

export const requirementCategories = [
  'goal',
  'actor',
  'context',
  'functional',
  'non_functional',
  'input_output',
  'constraint',
  'dependency',
  'acceptance_criteria',
  'assumption',
  'unknown',
] as const;

export const requirementPriorities = ['must', 'should', 'could', 'wont'] as const;
export const issueImpacts = [
  'architecture',
  'scope',
  'data_security',
  'user_journey',
  'other',
] as const;
export const issueImportance = ['critical', 'material', 'informational'] as const;

export const projectBriefSchema = z.string().trim().max(12_000);
export const requirementFieldsSchema = z.strictObject({
  category: z.enum(requirementCategories),
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(1200),
  priority: z.enum(requirementPriorities),
});

const code = z.string().regex(/^[A-Z][A-Z0-9-]{0,23}$/);
const evidence = z.string().trim().min(1).max(350);
const locale = z.enum(['vi', 'en']);

export const requirementExtractionInputSchema = z.strictObject({
  projectBrief: projectBriefSchema.min(1),
  locale,
});
export const extractedRequirementSchema = requirementFieldsSchema.extend({
  code,
  evidence: evidence.nullable(),
});
export const requirementExtractionOutputSchema = z.strictObject({
  requirements: z.array(extractedRequirementSchema).max(35),
});

export const ambiguityDetectionInputSchema = requirementExtractionInputSchema.extend({
  requirements: requirementExtractionOutputSchema.shape.requirements,
});
export const conflictDetectionInputSchema = ambiguityDetectionInputSchema;

const finding = z.strictObject({
  summary: z.string().trim().min(1).max(190),
  reason: z.string().trim().min(1).max(600),
  importance: z.enum(issueImportance),
  impact: z.enum(issueImpacts),
  requirementCodes: z.array(code).max(12),
  evidence: z.array(evidence).max(5),
});
export const ambiguityDetectionOutputSchema = z.strictObject({
  findings: z
    .array(
      finding.extend({
        kind: z.enum(['missing_information', 'ambiguity', 'out_of_scope', 'unverifiable_claim']),
      }),
    )
    .max(16),
});
export const conflictDetectionOutputSchema = z.strictObject({
  conflicts: z
    .array(
      finding.extend({
        requirementCodes: finding.shape.requirementCodes.min(2),
        evidence: finding.shape.evidence.min(2),
      }),
    )
    .max(8),
});
const analysisIssueSchema = finding.extend({
  code,
  kind: z.enum([
    'missing_information',
    'ambiguity',
    'conflict',
    'out_of_scope',
    'unverifiable_claim',
  ]),
});

export const suggestionGenerationInputSchema = requirementExtractionInputSchema.extend({
  issues: z.array(analysisIssueSchema).min(1).max(25),
});
export const suggestedOptionSchema = z.strictObject({
  text: z.string().trim().min(1).max(240),
  pros: z.string().trim().min(1).max(240),
  cons: z.string().trim().min(1).max(240),
});
export const suggestionGenerationOutputSchema = z.strictObject({
  questions: z
    .array(
      z.strictObject({
        text: z.string().trim().min(1).max(300),
        reason: z.string().trim().min(1).max(400),
        issueCodes: z.array(code).min(1).max(25),
        options: z.array(suggestedOptionSchema).min(2).max(3),
        defaultOption: z.number().int().min(0).max(2).nullable(),
      }),
    )
    .min(1)
    .max(4),
});

export type ExtractedRequirement = z.infer<typeof extractedRequirementSchema>;
export type AnalysisIssue = z.infer<typeof analysisIssueSchema>;
export type SuggestedOption = z.infer<typeof suggestedOptionSchema>;
