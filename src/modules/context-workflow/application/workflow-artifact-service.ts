import type { ExecutionDetail } from '@/modules/ai-execution/domain/execution-contract';
import type { WorkflowDraftArtifact, PhaseSubmissionArtifact } from '../domain/durable-workflow';
import type { PhaseOutputVersion } from '../domain/phase-context-contract';
import type { WorkflowActor } from '../domain/workflow-contract';

export function isMarkdownArtifact(execution: ExecutionDetail) {
  const text = execution.outputText;
  return (
    execution.status === 'succeeded' &&
    !!text?.trim() &&
    Buffer.byteLength(text, 'utf8') <= 800_000 &&
    !text.includes('\0')
  );
}

export function executionArtifact(
  actor: WorkflowActor,
  run: { id: string; phaseId: string; version: number },
  executionId: string,
): WorkflowDraftArtifact {
  return {
    id: run.id,
    ownerId: actor.actorId,
    projectId: actor.projectId,
    phaseId: run.phaseId,
    version: run.version,
    type: 'execution_markdown',
    mediaType: 'text/markdown',
    sourceExecutionId: executionId,
    reference: `/executions/${executionId}`,
    reviewStatus: 'draft',
  };
}

export function submissionArtifact(
  actor: WorkflowActor,
  output: PhaseOutputVersion,
): PhaseSubmissionArtifact {
  return {
    id: output.id,
    ownerId: actor.actorId,
    projectId: actor.projectId,
    phaseId: output.phaseId,
    version: output.version,
    type: 'phase_deliverables',
    mediaType: 'text/markdown',
    sourceExecutionId: output.executionId,
    content: output.deliverables,
    reviewStatus: output.approval?.decision ?? 'pending_review',
  };
}
