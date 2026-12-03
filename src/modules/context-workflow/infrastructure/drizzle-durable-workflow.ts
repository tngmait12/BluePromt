import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { getDb, type Database } from '@/infrastructure/db/client';
import {
  phasePrompts,
  projectPhases,
  projects,
  workflowRuns,
  workflowSteps,
  workflowTrace,
} from '@/infrastructure/db/schema';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import {
  workspaceConflict,
  workspaceNotFound,
} from '@/modules/workspace/domain/workspace-contract';
import { ownedProject } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import { assertPhaseDispatch } from '../application/phase-artifact-service';
import { executionArtifact } from '../application/workflow-artifact-service';
import {
  approvalTimeoutMs,
  maxAttempts,
  retryDelayMs,
  stepKeys,
  stepLeaseMs,
  workTimeoutMs,
  type WorkflowCheckpoints,
  type WorkflowClaim,
  type WorkflowModel,
  type WorkflowOutcome,
  type WorkflowRunView,
} from '../domain/durable-workflow';
import type { WorkflowActor } from '../domain/workflow-contract';
import { DrizzleWorkflowRepository } from './drizzle-workflow-repository';
import {
  activePhaseRun,
  stepWhere,
  trace,
  type RunRow,
  type StepRow,
  type WorkflowTransaction,
} from './drizzle-durable-state';

const scoping = (actor: WorkflowActor, phaseId: string) =>
  and(eq(workflowRuns.projectId, actor.projectId), eq(workflowRuns.phaseId, phaseId));
const after = (date: Date, ms: number) => new Date(date.getTime() + ms);

export class DrizzleDurableWorkflow implements WorkflowCheckpoints {
  private readonly workflows: DrizzleWorkflowRepository;
  private readonly executions: DrizzleExecutionRepository;

  constructor(
    private readonly db: Database = getDb(),
    private readonly clock = () => new Date(),
  ) {
    this.workflows = new DrizzleWorkflowRepository(db);
    this.executions = new DrizzleExecutionRepository(db);
  }

  async list(actor: WorkflowActor, phaseId: string): Promise<WorkflowRunView[]> {
    return this.db.transaction(async (tx) => {
      await ownedProject(tx, actor.actorId, actor.projectId, 'share');
      const [phase] = await tx
        .select({ id: projectPhases.id })
        .from(projectPhases)
        .where(and(eq(projectPhases.id, phaseId), eq(projectPhases.projectId, actor.projectId)));
      if (!phase) workspaceNotFound();
      const runs = await tx
        .select()
        .from(workflowRuns)
        .where(scoping(actor, phaseId))
        .orderBy(desc(sql`${workflowRuns.wakeAt} IS NOT NULL`), desc(workflowRuns.version))
        .limit(10)
        .for('share');
      const ids = runs.map((run) => run.id);
      if (!ids.length) return [];
      const steps = await tx.select().from(workflowSteps).where(inArray(workflowSteps.runId, ids));
      const events = await tx
        .select()
        .from(workflowTrace)
        .where(inArray(workflowTrace.runId, ids))
        .orderBy(desc(workflowTrace.id))
        .limit(150);
      return runs.map((run) => ({
        id: run.id,
        version: run.version,
        generation: run.generation,
        phasePromptId: run.phasePromptId,
        status: run.status,
        step: run.step,
        model: { provider: run.provider, modelId: run.modelId },
        deadlineAt: run.deadlineAt.toISOString(),
        nextAttemptAt: run.status === 'retry_wait' ? (run.wakeAt?.toISOString() ?? null) : null,
        errorCode: run.errorCode,
        artifact: run.draftExecutionId ? executionArtifact(actor, run, run.draftExecutionId) : null,
        steps: steps
          .filter((step) => step.runId === run.id)
          .sort((a, b) => stepKeys.indexOf(a.key) - stepKeys.indexOf(b.key))
          .map(({ key, status, attempts, completedAt }) => ({
            key,
            status,
            attempts,
            completedAt: completedAt?.toISOString() ?? null,
          })),
        trace: events
          .filter((event) => event.runId === run.id)
          .map(({ step, attempt, generation, event, errorCode, at }) => ({
            step,
            attempt,
            generation,
            event,
            errorCode,
            at: at.toISOString(),
          })),
      }));
    });
  }

  start(
    actor: WorkflowActor,
    phaseId: string,
    key: string,
    input: WorkflowModel & { phasePromptId: string; expectedRevision: number },
  ) {
    return this.db.transaction((tx) =>
      this.workflows.withProject(
        actor,
        true,
        async (session) => {
          const [existing] = await tx
            .select()
            .from(workflowRuns)
            .where(and(scoping(actor, phaseId), eq(workflowRuns.idempotencyKey, key)));
          if (existing) {
            if (
              existing.phasePromptId !== input.phasePromptId ||
              existing.provider !== input.provider ||
              existing.modelId !== input.modelId
            )
              workspaceConflict('Idempotency-Key đã được dùng cho một cấu hình workflow khác.');
            return { id: existing.id };
          }
          if (session.roadmap?.revision !== input.expectedRevision)
            workspaceConflict('Roadmap đã thay đổi. Hãy tải lại phase.');
          const phase =
            session.roadmap.phases.find((item) => item.id === phaseId) ?? workspaceNotFound();
          if (phase.status !== 'Running') workspaceConflict('Hãy chuyển phase sang Running trước.');
          assertPhaseDispatch(session, phaseId, input.phasePromptId);
          if (await activePhaseRun(tx, actor.projectId, phaseId))
            workspaceConflict('Phase đã có một lượt workflow đang hoạt động.');
          const [latest] = await tx
            .select({ version: workflowRuns.version })
            .from(workflowRuns)
            .where(scoping(actor, phaseId))
            .orderBy(desc(workflowRuns.version))
            .limit(1);
          const now = this.clock();
          const [run] = await tx
            .insert(workflowRuns)
            .values({
              projectId: actor.projectId,
              phaseId,
              phasePromptId: input.phasePromptId,
              idempotencyKey: key,
              version: (latest?.version ?? 0) + 1,
              provider: input.provider,
              modelId: input.modelId,
              wakeAt: now,
              deadlineAt: after(now, workTimeoutMs),
            })
            .returning();
          await tx.insert(workflowSteps).values(stepKeys.map((key) => ({ runId: run!.id, key })));
          await trace(tx, run!, 'queued');
          return { id: run!.id };
        },
        tx,
      ),
    );
  }

  command(
    actor: WorkflowActor,
    phaseId: string,
    input: {
      action: 'cancel' | 'resume';
      runId: string;
      generation: number;
    },
  ) {
    return this.db.transaction((tx) =>
      this.workflows.withProject(
        actor,
        true,
        async (session) => {
          const [run] = await tx
            .select()
            .from(workflowRuns)
            .where(and(scoping(actor, phaseId), eq(workflowRuns.id, input.runId)))
            .for('update');
          if (!run) workspaceNotFound();
          if (input.action === 'resume' && run.generation === input.generation + 1)
            return { id: run.id };
          if (run.generation !== input.generation) workspaceConflict('Lượt workflow đã thay đổi.');
          const [step] = await tx.select().from(workflowSteps).where(stepWhere(run));
          if (input.action === 'cancel') {
            if (run.status === 'cancelled') return { id: run.id };
            if (!run.wakeAt) workspaceConflict('Lượt workflow đã kết thúc.');
            await this.stop(tx, run, step!, actor.actorId, 'cancelled');
            return { id: run.id };
          }
          if (run.status !== 'failed' && run.status !== 'timed_out')
            workspaceConflict('Chỉ tiếp tục lượt workflow bị lỗi hoặc hết thời gian.');
          if (await activePhaseRun(tx, actor.projectId, phaseId))
            workspaceConflict('Phase đã có một lượt workflow đang hoạt động.');
          const waiting = run.step === 'approval';
          const phase =
            session.roadmap?.phases.find((item) => item.id === phaseId) ?? workspaceNotFound();
          if (waiting && run.outputId) {
            const output = session.artifacts.outputs.get(phaseId);
            if (phase.status !== 'Review' || output?.id !== run.outputId || output.approval)
              workspaceConflict('Artifact này không còn chờ duyệt.');
          } else {
            if (phase.status !== 'Running')
              workspaceConflict('Hãy chuyển phase sang Running trước.');
            assertPhaseDispatch(session, phaseId, run.phasePromptId);
          }
          const now = this.clock();
          const deadlineAt = after(now, waiting ? approvalTimeoutMs : workTimeoutMs);
          const generation = run.generation + 1;
          await tx
            .update(workflowRuns)
            .set({
              status: waiting ? 'awaiting_approval' : 'queued',
              wakeAt: waiting ? deadlineAt : now,
              generation,
              deadlineAt,
              errorCode: null,
            })
            .where(eq(workflowRuns.id, run.id));
          await tx
            .update(workflowSteps)
            .set({ status: waiting ? 'waiting' : 'pending', attempts: 0 })
            .where(stepWhere(run));
          await trace(tx, { ...run, generation }, 'resumed');
          return { id: run.id };
        },
        tx,
      ),
    );
  }

  async due(limit: number) {
    const due = await this.db
      .select({ id: workflowRuns.id })
      .from(workflowRuns)
      .where(lte(workflowRuns.wakeAt, this.clock()))
      .orderBy(asc(workflowRuns.wakeAt), asc(workflowRuns.id))
      .limit(limit);
    return due.map(({ id }) => id);
  }

  async claim(id: string): Promise<WorkflowClaim | null> {
    return this.db.transaction(async (tx) => {
      const now = this.clock();
      const [row] = await tx
        .select({
          run: workflowRuns,
          ownerId: projects.userId,
          promptId: phasePrompts.promptId,
        })
        .from(workflowRuns)
        .innerJoin(projects, eq(projects.id, workflowRuns.projectId))
        .innerJoin(phasePrompts, eq(phasePrompts.id, workflowRuns.phasePromptId))
        .where(and(eq(workflowRuns.id, id), lte(workflowRuns.wakeAt, now)))
        .for('update', { of: workflowRuns, skipLocked: true });
      if (!row) return null;
      const { run, ownerId, promptId } = row;
      const [step] = await tx.select().from(workflowSteps).where(stepWhere(run));
      if (!step) throw new Error('Workflow step missing');
      if (run.deadlineAt <= now) {
        await this.stop(tx, run, step, ownerId, 'timed_out');
        return null;
      }
      const recovering = run.status === 'running';
      const attempts = step.attempts + (recovering ? 0 : 1);
      const token = randomUUID();
      await tx
        .update(workflowRuns)
        .set({
          status: 'running',
          claimToken: token,
          wakeAt: new Date(Math.min(run.deadlineAt.getTime(), after(now, stepLeaseMs).getTime())),
          errorCode: null,
        })
        .where(eq(workflowRuns.id, id));
      await tx.update(workflowSteps).set({ status: 'running', attempts }).where(stepWhere(run));
      await trace(tx, run, recovering ? 'recovered' : 'started', attempts);
      return { run, step: { executionId: step.executionId, attempts }, ownerId, promptId, token };
    });
  }

  checkPrompt(claim: WorkflowClaim, tx?: WorkflowTransaction) {
    const { run, ownerId } = claim;
    return this.workflows.withProject(
      { actorId: ownerId, projectId: run.projectId },
      false,
      async (session) => {
        const phase = session.roadmap?.phases.find((item) => item.id === run.phaseId);
        if (phase?.status !== 'Running') workspaceConflict('Phase không còn ở trạng thái Running.');
        return assertPhaseDispatch(session, run.phaseId, run.phasePromptId);
      },
      tx,
    );
  }

  async bindExecution(claim: WorkflowClaim, executionId: string) {
    return this.db.transaction(async (tx) => {
      const run = await this.lockClaim(tx, claim);
      if (!run || run.deadlineAt <= this.clock()) return false;
      await tx.update(workflowSteps).set({ executionId }).where(stepWhere(run));
      return true;
    });
  }

  finish(claim: WorkflowClaim, outcome: WorkflowOutcome) {
    return this.db.transaction(async (tx) => {
      // Match the lock order of phase review and cancellation for the draft checkpoint.
      if (outcome.kind === 'complete' && outcome.draftExecutionId)
        await this.checkPrompt(claim, tx);
      const run = await this.lockClaim(tx, claim);
      if (!run) return;
      const [step] = await tx.select().from(workflowSteps).where(stepWhere(run));
      if (!step) throw new Error('Workflow step missing');
      const now = this.clock();
      if (run.deadlineAt <= now) {
        await this.stop(tx, run, step, claim.ownerId, 'timed_out');
        return;
      }
      if (outcome.kind === 'pending') {
        await tx
          .update(workflowRuns)
          .set({
            wakeAt: new Date(Math.min(run.deadlineAt.getTime(), after(now, 15_000).getTime())),
          })
          .where(eq(workflowRuns.id, run.id));
        return;
      }
      if (outcome.kind === 'failed') {
        const attemptLimit = outcome.errorCode === 'PROVIDER_TIMEOUT' ? 2 : maxAttempts;
        const retry = outcome.retryable && step.attempts < attemptLimit;
        await tx
          .update(workflowSteps)
          .set({
            status: retry ? 'retry_wait' : 'failed',
            ...(outcome.executionFinished ? { executionId: null } : {}),
          })
          .where(stepWhere(run));
        await tx
          .update(workflowRuns)
          .set({
            status: retry ? 'retry_wait' : 'failed',
            claimToken: null,
            errorCode: outcome.errorCode,
            wakeAt: retry
              ? new Date(
                  Math.min(
                    run.deadlineAt.getTime(),
                    after(now, retryDelayMs(step.attempts)).getTime(),
                  ),
                )
              : null,
          })
          .where(eq(workflowRuns.id, run.id));
        await trace(
          tx,
          run,
          retry ? 'retry_scheduled' : 'failed',
          step.attempts,
          outcome.errorCode,
        );
        return;
      }
      const next = stepKeys[stepKeys.indexOf(run.step) + 1]!;
      await tx
        .update(workflowSteps)
        .set({ status: 'succeeded', completedAt: now })
        .where(stepWhere(run));
      await trace(tx, run, 'checkpoint', step.attempts);
      const waiting = next === 'approval';
      const deadlineAt = waiting ? after(now, approvalTimeoutMs) : run.deadlineAt;
      await tx
        .update(workflowRuns)
        .set({
          status: waiting ? 'awaiting_approval' : 'queued',
          claimToken: null,
          step: next,
          wakeAt: waiting ? deadlineAt : now,
          deadlineAt,
          ...(outcome.draftExecutionId ? { draftExecutionId: outcome.draftExecutionId } : {}),
        })
        .where(eq(workflowRuns.id, run.id));
      if (waiting) {
        await tx
          .update(workflowSteps)
          .set({ status: 'waiting' })
          .where(stepWhere({ ...run, step: next }));
        await trace(tx, { ...run, step: next }, 'awaiting_approval');
      }
    });
  }

  async successfulExecution(runId: string) {
    const [step] = await this.db
      .select({ executionId: workflowSteps.executionId })
      .from(workflowSteps)
      .where(
        and(
          eq(workflowSteps.runId, runId),
          eq(workflowSteps.key, 'execute_prompt'),
          eq(workflowSteps.status, 'succeeded'),
        ),
      );
    return step?.executionId ?? null;
  }

  private async lockClaim(tx: WorkflowTransaction, claim: WorkflowClaim) {
    const [run] = await tx
      .select()
      .from(workflowRuns)
      .where(and(eq(workflowRuns.id, claim.run.id), eq(workflowRuns.claimToken, claim.token)))
      .for('update');
    return run;
  }

  private async stop(
    tx: WorkflowTransaction,
    run: RunRow,
    step: StepRow,
    ownerId: string,
    status: 'cancelled' | 'timed_out',
  ) {
    const errorCode = status === 'timed_out' ? 'TIMEOUT' : null;
    const executionStatus = step.executionId
      ? await this.executions.markCancellation(tx, ownerId, step.executionId)
      : null;
    await tx
      .update(workflowSteps)
      .set({
        status,
        ...(status === 'timed_out' && executionStatus !== 'succeeded' ? { executionId: null } : {}),
      })
      .where(stepWhere(run));
    await tx
      .update(workflowRuns)
      .set({ status, wakeAt: null, claimToken: null, errorCode })
      .where(eq(workflowRuns.id, run.id));
    await trace(tx, run, status, step.attempts, errorCode);
  }
}
