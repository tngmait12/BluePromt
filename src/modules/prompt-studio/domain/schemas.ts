import { z } from 'zod/v4';

export const StudioModeSchema = z.enum(['general', 'technical']);
export const OutputLanguageSchema = z.enum(['vi', 'en']);
export const DetailLevelSchema = z.enum(['concise', 'standard', 'detailed']);
export const TaskTypeSchema = z.enum([
  'general',
  'writing',
  'coding',
  'analysis',
  'extraction',
  'planning',
]);
export const ProviderSlugSchema = z.enum(['openai', 'anthropic', 'google']);

export const PromptVariableSchema = z.object({
  name: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .max(64)
    .describe('ASCII snake_case variable identifier'),
  description: z.string().max(240).describe('Short description of the variable'),
  required: z.boolean().describe('Whether the variable is required for execution'),
});

export const PromptAssumptionSchema = z.object({
  statement: z.string().min(1).max(400).describe('Inferred assumption not explicitly stated'),
  reason: z.string().min(1).max(400).describe('Why this assumption was made'),
  status: z.literal('Assumed').describe('Always Assumed until confirmed by user'),
});

export const MissingInformationItemSchema = z.object({
  topic: z.string().min(1).max(120).describe('Missing topic name'),
  question: z.string().min(1).max(400).describe('Clarifying question for the user'),
  severity: z.enum(['low', 'medium', 'high']).describe('Impact on prompt quality'),
});

export const PromptAnalysisRequestSchema = z.object({
  rawInput: z.string().trim().min(5).max(20000),
  mode: StudioModeSchema.default('general'),
  outputLanguage: OutputLanguageSchema.default('vi'),
  detailLevel: DetailLevelSchema.default('standard'),
  taskType: TaskTypeSchema.default('general'),
  provider: ProviderSlugSchema.optional(),
  modelId: z.string().trim().min(1).max(120).optional(),
});

export const PromptAnalysisOutputSchema = z.object({
  title: z.string().min(1).max(120).describe('Short title for the prompt'),
  taskType: TaskTypeSchema.describe('Classified task type'),
  objective: z.string().min(1).max(1000).describe('Clear goal of the prompt'),
  context: z.string().max(2000).describe('Background context stated by the user'),
  input: z.string().max(1000).describe('Expected input data description'),
  task: z.string().min(1).max(2000).describe('Core action/instructions to perform'),
  constraints: z.array(z.string().max(400)).max(15).describe('Rules and boundaries'),
  expectedOutput: z.string().min(1).max(1500).describe('Format and structure of output'),
  assumptions: z
    .array(PromptAssumptionSchema)
    .max(12)
    .describe('Explicit assumptions inferred by analyzer'),
  missingInformation: z
    .array(MissingInformationItemSchema)
    .max(12)
    .describe('Missing information that user should clarify'),
  variables: z
    .array(PromptVariableSchema)
    .max(20)
    .describe('Detected template variables'),
});

export const GenerateFinalPromptRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  taskType: TaskTypeSchema,
  mode: StudioModeSchema.default('general'),
  outputLanguage: OutputLanguageSchema.default('vi'),
  detailLevel: DetailLevelSchema.default('standard'),
  objective: z.string().trim().min(1).max(1000),
  context: z.string().max(2000).default(''),
  input: z.string().max(1000).default(''),
  task: z.string().trim().min(1).max(2000),
  constraints: z.array(z.string().max(400)).max(15).default([]),
  expectedOutput: z.string().trim().min(1).max(1500),
  assumptions: z
    .array(
      z.object({
        statement: z.string().min(1).max(400),
        confirmed: z.boolean().default(false),
      }),
    )
    .max(12)
    .default([]),
  variables: z.array(PromptVariableSchema).max(20).default([]),
  provider: ProviderSlugSchema.optional(),
  modelId: z.string().trim().min(1).max(120).optional(),
});

export const GenerateFinalPromptOutputSchema = z.object({
  systemPrompt: z
    .string()
    .max(4000)
    .nullable()
    .describe('Optional system instruction for technical/advanced use'),
  finalPrompt: z
    .string()
    .min(1)
    .max(20000)
    .describe('Structured final prompt with {{variable}} placeholders'),
  variables: z.array(PromptVariableSchema).max(20).describe('Variables used in finalPrompt'),
  changeNotes: z.array(z.string().max(300)).max(10).describe('Summary of structuring choices'),
});

export const SavePromptVersionRequestSchema = z.object({
  promptId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(500).nullable().optional(),
  taskType: TaskTypeSchema.default('general'),
  content: z.string().trim().min(1).max(20000),
  systemPrompt: z.string().max(4000).nullable().optional(),
  variablesSchema: z.array(PromptVariableSchema).max(20).default([]),
  analysisResult: z.record(z.string(), z.unknown()).nullable().optional(),
  changeSummary: z.string().max(300).optional(),
});

export type PromptAnalysisRequest = z.infer<typeof PromptAnalysisRequestSchema>;
export type PromptAnalysisOutput = z.infer<typeof PromptAnalysisOutputSchema>;
export type GenerateFinalPromptRequest = z.infer<typeof GenerateFinalPromptRequestSchema>;
export type GenerateFinalPromptOutput = z.infer<typeof GenerateFinalPromptOutputSchema>;
export type SavePromptVersionRequest = z.infer<typeof SavePromptVersionRequestSchema>;
export type PromptVariable = z.infer<typeof PromptVariableSchema>;

/**
 * Deterministically extracts valid `{{variable_name}}` placeholders from prompt text.
 */
export function extractTemplateVariables(content: string): string[] {
  const matches = content.matchAll(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g);
  const seen = new Set<string>();
  for (const match of matches) {
    if (match[1]) {
      seen.add(match[1]);
    }
  }
  return Array.from(seen);
}

/**
 * Formats a prompt cleanly for Markdown or JSON export (never includes secrets).
 */
export function formatPromptExport(
  format: 'markdown' | 'json',
  payload: {
    title: string;
    taskType: string;
    outputLanguage: 'vi' | 'en';
    systemPrompt: string | null;
    finalPrompt: string;
    variables: PromptVariable[];
    taskTemplateVersion?: string;
  },
): string {
  if (format === 'json') {
    return JSON.stringify(payload, null, 2);
  }

  const lines: string[] = [
    `# ${payload.title}`,
    '',
    `- **Task Type**: \`${payload.taskType}\``,
    `- **Output Language**: \`${payload.outputLanguage}\``,
  ];

  if (payload.taskTemplateVersion) {
    lines.push(`- **Task Template Version**: \`${payload.taskTemplateVersion}\``);
  }

  if (payload.systemPrompt) {
    lines.push('', '## System Prompt', '', '```text', payload.systemPrompt, '```');
  }

  lines.push('', '## Prompt', '', '```text', payload.finalPrompt, '```');

  if (payload.variables.length > 0) {
    lines.push('', '## Variables');
    for (const v of payload.variables) {
      lines.push(`- \`{{${v.name}}}\` (${v.required ? 'required' : 'optional'}): ${v.description}`);
    }
  }

  return lines.join('\n');
}
