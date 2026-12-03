import { z } from 'zod/v4';
import { phaseOutputsSchema, type PhaseDefinition, type PhaseOutput } from './workflow-contract';

export const defaultContextBudget = 24_000;
export const maximumContextBudget = 64_000;
const selectedIds = z
  .array(z.uuid())
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length);
export const contextSelectionSchema = z.strictObject({
  requirementIds: selectedIds.optional(),
  decisionIds: selectedIds.default([]),
});
const revision = z.number().int().positive();
const note = z.string().trim().min(1).max(2000);
export const generatePhasePromptSchema = z.strictObject({
  expectedRevision: revision,
  selection: contextSelectionSchema.default({ decisionIds: [] }),
  budget: z.number().int().min(1024).max(maximumContextBudget).default(defaultContextBudget),
});
export const submitPhaseOutputSchema = z.strictObject({
  expectedRevision: revision,
  phasePromptId: z.uuid(),
  executionId: z.uuid().optional(),
  outputs: phaseOutputsSchema.optional(),
  note,
});
export const reviewPhaseOutputSchema = z.strictObject({
  expectedRevision: revision,
  outputId: z.uuid(),
  decision: z.enum(['approved', 'changes_requested', 'rejected']),
  note,
});
export const reopenPhaseSchema = z.strictObject({ expectedRevision: revision, note });

export type ContextSelection = z.infer<typeof contextSelectionSchema>;
export type ContextItem = {
  category: 'project' | 'requirement' | 'decision' | 'document' | 'execution_output';
  sourceId: string;
  version: string;
  field?: string;
  label: string;
  content: string;
  status?: string;
};
export type SnapshotPayload = {
  selection: ContextSelection;
  phase: Omit<PhaseDefinition, 'order'>;
  workflowTemplate: string;
  dependencies: {
    phaseId: string;
    title: string;
    reason: string;
    approvedVersion: string | null;
  }[];
  items: ContextItem[];
  unresolvedInputs: string[];
};
export type ContextSnapshot = {
  id: string;
  templateVersion: string;
  payload: SnapshotPayload;
  sourceDigest: string;
  budget: number;
  estimatedTokens: number;
  createdAt: string;
};
export type PhasePrompt = {
  id: string;
  phaseId: string;
  promptId: string;
  promptVersionId: string;
  version: number;
  snapshot: ContextSnapshot;
};
export type PhaseApproval = {
  outputId: string;
  actorId: string;
  decision: z.infer<typeof reviewPhaseOutputSchema>['decision'];
  note: string;
  createdAt: string;
};
export type PhaseOutputVersion = {
  id: string;
  phaseId: string;
  phasePromptId: string;
  version: number;
  executionId: string | null;
  deliverables: PhaseOutput[];
  createdAt: string;
  approval: PhaseApproval | null;
};
