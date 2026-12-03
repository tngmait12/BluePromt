import {
  workspaceConflict,
  workspaceNotFound,
} from '@/modules/workspace/domain/workspace-contract';
import type { ContextSelection } from '../domain/phase-context-contract';
import { phasePromptTemplateVersion } from '../domain/phase-prompt-template';
import type { Phase, PhaseStatus, Roadmap } from '../domain/workflow-contract';
import type { WorkflowSession } from '../domain/workflow-repository';
import {
  assertCanGeneratePhasePrompt,
  assertPhaseTransition,
  prerequisitesNotMet,
} from '../domain/workflow-rules';
import { buildPhasePrompt, selectPhaseContext } from './phase-context';

export async function freezePhasePrompt(
  session: WorkflowSession,
  roadmap: Roadmap,
  phase: Phase,
  selection: ContextSelection,
  budget: number,
) {
  const { payload, missingSelection, hasConfirmedRequirement } = selectPhaseContext(
    roadmap,
    phase,
    { ...session, outputs: session.artifacts.outputs },
    selection,
  );
  if (missingSelection) workspaceNotFound();
  if (
    !hasConfirmedRequirement &&
    phase.inputs.some((i) => i.required && i.kind === 'confirmed_requirements')
  )
    prerequisitesNotMet(['Chọn ít nhất một requirement đã Confirmed cho phase này.']);
  const { content, estimatedTokens, sourceDigest } = buildPhasePrompt(payload, budget);
  return session.artifacts.createPrompt({
    phaseId: phase.id,
    version: (session.artifacts.prompts.get(phase.id)?.version ?? 0) + 1,
    title: `${phase.title} · ${session.project.name}`,
    content,
    snapshot: {
      templateVersion: phasePromptTemplateVersion,
      payload,
      sourceDigest,
      budget,
      estimatedTokens,
    },
  });
}

export function assertCurrentPhasePrompt(
  session: WorkflowSession,
  roadmap: Roadmap,
  phase: Phase,
  phasePromptId: string,
) {
  const prompt = session.artifacts.prompts.get(phase.id);
  if (prompt?.id !== phasePromptId) workspaceConflict('Hãy dùng phase prompt mới nhất.');
  const impacts = session.impacts.get(phase.id);
  if (impacts) prerequisitesNotMet(impacts);
  return prompt;
}

export function assertPhaseDispatch(
  session: WorkflowSession,
  phaseId: string,
  phasePromptId: string,
) {
  const roadmap = session.roadmap ?? workspaceNotFound();
  const phase = roadmap.phases.find((p) => p.id === phaseId) ?? workspaceNotFound();
  if (session.project.status === 'archived')
    workspaceConflict('Project đã lưu trữ, chỉ có thể đọc.');
  assertCanGeneratePhasePrompt(roadmap, phase, session.sources);
  return assertCurrentPhasePrompt(session, roadmap, phase, phasePromptId);
}

export async function recordPhaseSubmission(
  session: WorkflowSession,
  phase: Phase,
  phasePromptId: string,
  executionId: string | null,
) {
  return session.artifacts.createOutput({
    phaseId: phase.id,
    phasePromptId,
    executionId,
    version: (session.artifacts.outputs.get(phase.id)?.version ?? 0) + 1,
    deliverables: phase.outputs,
  });
}

export async function recordPhaseReview(
  session: WorkflowSession,
  roadmap: Roadmap,
  phase: Phase,
  outputId: string,
  decision: 'approved' | 'changes_requested' | 'rejected',
  note: string,
): Promise<PhaseStatus> {
  const output = session.artifacts.outputs.get(phase.id);
  if (phase.status !== 'Review' || output?.id !== outputId || output.approval)
    workspaceConflict('Phiên bản output này không còn chờ duyệt.');
  const target = {
    approved: 'Approved',
    changes_requested: 'Running',
    rejected: 'Failed',
  } as const;
  if (decision === 'approved') {
    assertPhaseTransition(roadmap, phase, target[decision], session.sources);
    assertCurrentPhasePrompt(session, roadmap, phase, output.phasePromptId);
  }
  await session.artifacts.createApproval(phase.id, { outputId, decision, note });
  return target[decision];
}
