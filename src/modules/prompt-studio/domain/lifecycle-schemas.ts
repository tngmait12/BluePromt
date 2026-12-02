import { z } from 'zod/v4';
import {
  OutputLanguageSchema,
  PromptVariableSchema,
  ProviderSlugSchema,
  TaskTypeSchema,
  type PromptVariable,
} from './schemas';

export const EvaluationDimensionKeySchema = z.enum([
  'clarity',
  'context_sufficiency',
  'completeness',
  'consistency',
  'constraints',
  'output_definition',
  'testability',
]);

export const EvaluationDimensionResultSchema = z.object({
  dimension: EvaluationDimensionKeySchema,
  score: z.number().min(0).max(100).describe('Heuristic rubric score 0-100'),
  severity: z.enum(['low', 'medium', 'high']).describe('Issue severity for this dimension'),
  evidence: z.string().min(1).max(600).describe('Quoted or specific evidence from the prompt'),
  reason: z.string().min(1).max(600).describe('Why this score and severity were assigned'),
  actionableSuggestions: z
    .array(z.string().min(1).max(400))
    .min(1)
    .max(5)
    .describe('Concrete improvements the user can apply'),
});

export const PromptEvaluationRequestSchema = z.object({
  content: z.string().trim().min(1).max(20000),
  taskType: TaskTypeSchema.default('general'),
  outputLanguage: OutputLanguageSchema.default('vi'),
  provider: ProviderSlugSchema.optional(),
  modelId: z.string().trim().min(1).max(120).optional(),
});

export const PromptEvaluationOutputSchema = z.object({
  overallScore: z.number().min(0).max(100),
  disclaimer: z
    .string()
    .min(1)
    .max(400)
    .describe('Explicit note that score is heuristic guidance, not absolute truth'),
  dimensions: z.array(EvaluationDimensionResultSchema).length(7),
  summary: z.string().min(1).max(800),
});

export const CreatePromptVersionInputSchema = z.object({
  content: z.string().trim().min(1).max(20000),
  variablesSchema: z.array(PromptVariableSchema).max(20).optional(),
  changeSummary: z.string().trim().min(1).max(300),
  sourceType: z.enum(['manual', 'generated', 'restored', 'workspace']).default('manual'),
});

export const LibraryQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  taskType: TaskTypeSchema.optional(),
  tag: z.string().trim().max(64).optional(),
  favoriteOnly: z.boolean().default(false),
  archived: z.boolean().default(false),
  sortBy: z.enum(['updatedAt', 'title']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});

export const UpdatePromptMetaSchema = z.object({
  isFavorite: z.boolean().optional(),
  archived: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
});

export type EvaluationDimensionKey = z.infer<typeof EvaluationDimensionKeySchema>;
export type PromptEvaluationOutput = z.infer<typeof PromptEvaluationOutputSchema>;
export type LibraryQuery = z.infer<typeof LibraryQuerySchema>;

export interface VersionDiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
}

export interface PromptVersionDiff {
  fromVersion: number;
  toVersion: number;
  contentChanged: boolean;
  variablesAdded: string[];
  variablesRemoved: string[];
  lines: VersionDiffLine[];
}

/**
 * Computes a deterministic line-by-line & field-level diff between two immutable prompt versions.
 */
export function computeVersionDiff(
  from: { versionNumber: number; content: string; variablesSchema: PromptVariable[] },
  to: { versionNumber: number; content: string; variablesSchema: PromptVariable[] },
): PromptVersionDiff {
  const fromLines = from.content.split('\n');
  const toLines = to.content.split('\n');
  const fromSet = new Set(fromLines);
  const toSet = new Set(toLines);

  const lines: VersionDiffLine[] = [];
  for (const line of fromLines) {
    if (!toSet.has(line)) {
      lines.push({ type: 'removed', text: line });
    }
  }
  for (const line of toLines) {
    lines.push({ type: fromSet.has(line) ? 'unchanged' : 'added', text: line });
  }

  const fromVars = new Set(from.variablesSchema.map((v) => v.name));
  const toVars = new Set(to.variablesSchema.map((v) => v.name));

  return {
    fromVersion: from.versionNumber,
    toVersion: to.versionNumber,
    contentChanged: from.content !== to.content,
    variablesAdded: [...toVars].filter((v) => !fromVars.has(v)),
    variablesRemoved: [...fromVars].filter((v) => !toVars.has(v)),
    lines,
  };
}

/**
 * Exports prompt content and safe metadata to Markdown or JSON.
 * Strictly excludes secrets and private internal system instructions.
 */
export function formatSafePromptExport(
  format: 'markdown' | 'json',
  payload: {
    id: string;
    title: string;
    description: string | null;
    taskType: string;
    versionNumber: number;
    sourceType: string;
    changeSummary: string | null;
    content: string;
    variables: PromptVariable[];
    tags: string[];
    createdAt: string;
  },
): string {
  if (format === 'json') {
    return JSON.stringify(
      {
        id: payload.id,
        title: payload.title,
        description: payload.description,
        taskType: payload.taskType,
        versionNumber: payload.versionNumber,
        sourceType: payload.sourceType,
        changeSummary: payload.changeSummary,
        content: payload.content,
        variables: payload.variables,
        tags: payload.tags,
        createdAt: payload.createdAt,
      },
      null,
      2,
    );
  }

  const lines: string[] = [
    `# ${payload.title}`,
    '',
    `- **Prompt ID**: \`${payload.id}\``,
    `- **Version**: \`v${payload.versionNumber}\` (${payload.sourceType})`,
    `- **Task Type**: \`${payload.taskType}\``,
    `- **Created At**: \`${payload.createdAt}\``,
  ];

  if (payload.tags.length > 0) {
    lines.push(`- **Tags**: ${payload.tags.map((t) => `\`${t}\``).join(', ')}`);
  }
  if (payload.changeSummary) {
    lines.push(`- **Change Summary**: ${payload.changeSummary}`);
  }
  if (payload.description) {
    lines.push('', payload.description);
  }

  lines.push('', '## Prompt Content', '', '```text', payload.content, '```');

  if (payload.variables.length > 0) {
    lines.push('', '## Variables');
    for (const v of payload.variables) {
      lines.push(`- \`{{${v.name}}}\` (${v.required ? 'required' : 'optional'}): ${v.description}`);
    }
  }

  return lines.join('\n');
}
