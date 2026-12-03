import { z } from 'zod/v4';

export const phaseStatuses = [
  'Draft',
  'Ready',
  'Running',
  'Review',
  'Approved',
  'Blocked',
  'Failed',
  'Skipped',
] as const;
export const projectTypes = [
  'software',
  'web',
  'mobile',
  'api',
  'data',
  'content',
  'research',
  'other',
] as const;
const key = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const text = z.string().trim().min(1).max(2000);
export const phaseInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({ key, label: text, required: z.boolean(), kind: z.literal('brief') }),
  z.strictObject({
    key,
    label: text,
    required: z.boolean(),
    kind: z.literal('confirmed_requirements'),
  }),
  z.strictObject({
    key,
    label: text,
    required: z.boolean(),
    kind: z.literal('document'),
    docType: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
  }),
  z.strictObject({
    key,
    label: text,
    required: z.boolean(),
    kind: z.literal('phase_output'),
    phaseKey: key,
    deliverableKey: key,
  }),
]);
export const phaseDefinitionSchema = z.strictObject({
  key,
  order: z.number().int().min(1).max(100),
  title: text,
  objective: text,
  inputs: z.array(phaseInputSchema).max(30),
  deliverables: z
    .array(z.strictObject({ key, label: text }))
    .min(1)
    .max(30),
  acceptanceCriteria: z.array(text).min(1).max(30),
});
export const dependencySchema = z.strictObject({
  phaseKey: key,
  dependsOnPhaseKey: key,
  reason: text,
});
export const graphSchema = z.strictObject({
  phases: z.array(phaseDefinitionSchema).min(1).max(50),
  dependencies: z.array(dependencySchema).max(500),
});
export const workflowTemplateSchema = graphSchema.extend({
  key,
  version: z.string().regex(/^[1-9]\d*\.\d+\.\d+$/),
  title: text,
  scope: z.enum(['system', 'project']),
  applicability: z.strictObject({
    projectTypes: z.array(z.enum(projectTypes)).min(1).max(8),
    description: text,
  }),
});
export const customTemplateSchema = workflowTemplateSchema.extend({ scope: z.literal('project') });
export const generateRoadmapSchema = z.strictObject({
  templateId: z.uuid().optional(),
  projectType: z.enum(projectTypes),
});
export const editRoadmapSchema = graphSchema.extend({
  expectedRevision: z.number().int().positive(),
});
export const phaseOutputsSchema = z
  .array(z.strictObject({ deliverableKey: key, content: z.string().trim().min(1).max(12000) }))
  .max(30);
export const phaseMutationSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('transition'),
    expectedRevision: z.number().int().positive(),
    status: z.enum(phaseStatuses),
    note: text,
  }),
  z.strictObject({
    action: z.literal('outputs'),
    expectedRevision: z.number().int().positive(),
    outputs: phaseOutputsSchema,
  }),
]);
export type PhaseStatus = (typeof phaseStatuses)[number];
export type ProjectType = (typeof projectTypes)[number];
export type PhaseDefinition = z.infer<typeof phaseDefinitionSchema>;
export type PhaseInput = z.infer<typeof phaseInputSchema>;
export type Dependency = z.infer<typeof dependencySchema>;
export type WorkflowGraph = z.infer<typeof graphSchema>;
export type WorkflowTemplate = z.infer<typeof workflowTemplateSchema>;
export type PhaseMutation = z.infer<typeof phaseMutationSchema>;
export type PhaseOutput = Extract<PhaseMutation, { action: 'outputs' }>['outputs'][number];
export type Phase = PhaseDefinition & { id: string; status: PhaseStatus; outputs: PhaseOutput[] };
export type Roadmap = {
  projectId: string;
  projectType: ProjectType;
  revision: number;
  templateId: string;
  template: WorkflowTemplate;
  phases: Phase[];
  dependencies: Dependency[];
};
export type TemplateRecord = { id: string; definition: WorkflowTemplate };
export type WorkflowSources = {
  brief: string;
  confirmedRequirementCount: number;
  clarificationBlocked: boolean;
  impactedPhaseIds?: ReadonlySet<string>;
  documents: {
    id: string;
    docType: string;
    version: number;
    approved: boolean;
    stale: boolean;
    content: string;
  }[];
};
export type WorkflowActor = { actorId: string; projectId: string };
