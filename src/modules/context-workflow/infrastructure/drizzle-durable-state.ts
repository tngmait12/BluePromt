import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '@/infrastructure/db/client';
import { workflowRuns, workflowSteps, workflowTrace } from '@/infrastructure/db/schema';
import { workspaceConflict } from '@/modules/workspace/domain/workspace-contract';
import { activeRunStatuses, type TraceCode, type TraceEvent } from '../domain/durable-workflow';
import type { PhaseApproval } from '../domain/phase-context-contract';

export type WorkflowTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type RunRow = typeof workflowRuns.$inferSelect;
export type StepRow = typeof workflowSteps.$inferSelect;

export function stepWhere(run: Pick<RunRow, 'id' | 'step'>) {
  return and(eq(workflowSteps.runId, run.id), eq(workflowSteps.key, run.step));
}

export async function activePhaseRun(tx: WorkflowTransaction, projectId: string, phaseId: string) {
  const [run] = await tx
    .select()
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.projectId, projectId),
        eq(workflowRuns.phaseId, phaseId),
        inArray(workflowRuns.status, activeRunStatuses),
      ),
    )
    .for('update');
  return run;
}

export async function trace(
  tx: WorkflowTransaction,
  run: Pick<RunRow, 'id' | 'step' | 'generation'>,
  event: TraceEvent,
  attempt = 0,
  errorCode: TraceCode | null = null,
) {
  await tx.insert(workflowTrace).values({
    runId: run.id,
    step: run.step,
    generation: run.generation,
    attempt,
    event,
    errorCode,
  });
}

export async function attachSubmission(
  tx: WorkflowTransaction,
  output: { id: string; projectId: string; phaseId: string; executionId: string | null },
) {
  const run = await activePhaseRun(tx, output.projectId, output.phaseId);
  if (!run) return;
  if (
    run.status !== 'awaiting_approval' ||
    !output.executionId ||
    run.draftExecutionId !== output.executionId ||
    run.outputId ||
    run.deadlineAt.getTime() <= Date.now()
  )
    workspaceConflict(
      'Hãy dùng bản nháp của lượt workflow đang chờ duyệt, hoặc hủy lượt đó để gửi output khác.',
    );
  await tx.update(workflowRuns).set({ outputId: output.id }).where(eq(workflowRuns.id, run.id));
  await trace(tx, run, 'submitted');
}

export async function checkpointApproval(
  tx: WorkflowTransaction,
  projectId: string,
  phaseId: string,
  approval: Pick<PhaseApproval, 'outputId' | 'decision'>,
) {
  const run = await activePhaseRun(tx, projectId, phaseId);
  if (!run) return;
  if (
    run.status !== 'awaiting_approval' ||
    run.outputId !== approval.outputId ||
    run.deadlineAt.getTime() <= Date.now()
  )
    workspaceConflict('Lượt workflow đã hết thời gian hoặc đang chờ duyệt một artifact khác.');
  const decision = approval.decision;
  await tx
    .update(workflowSteps)
    .set({ status: 'succeeded', completedAt: new Date() })
    .where(stepWhere(run));
  await tx
    .update(workflowRuns)
    .set({
      status: decision === 'approved' ? 'succeeded' : decision,
      wakeAt: null,
    })
    .where(eq(workflowRuns.id, run.id));
  await trace(tx, run, decision);
}
