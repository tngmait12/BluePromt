import { AppError } from '@/shared/errors/app-error';
import type { ExecutionService } from '@/modules/ai-execution/application/execution-service';
import type { ExecutionStore } from '@/modules/ai-execution/domain/execution-store';
import {
  classifyStepFailure,
  type WorkflowCheckpoints,
  type WorkflowClaim,
  type WorkflowOutcome,
} from '../domain/durable-workflow';
import { isMarkdownArtifact } from './workflow-artifact-service';

export class DurableWorkflowRunner {
  constructor(
    private readonly checkpoints: WorkflowCheckpoints,
    private readonly execution: {
      service: ExecutionService;
      store: Pick<ExecutionStore, 'getDetail' | 'requestCancel'>;
    },
  ) {}

  async tick(runId: string, signal: AbortSignal) {
    signal.throwIfAborted();
    const claim = await this.checkpoints.claim(runId);
    if (!claim) return false;
    let outcome: WorkflowOutcome;
    try {
      outcome = await this.process(claim, signal);
      if (outcome.kind === 'complete' && outcome.draftExecutionId) {
        await this.checkpoints.finish(claim, outcome);
        return false;
      }
    } catch (error) {
      const failure =
        error instanceof AppError
          ? classifyStepFailure(error.code, error.retryable)
          : classifyStepFailure(undefined);
      outcome = { kind: 'failed', ...failure };
    }
    await this.checkpoints.finish(claim, outcome);
    return outcome.kind === 'complete';
  }

  private async process(claim: WorkflowClaim, signal: AbortSignal): Promise<WorkflowOutcome> {
    const { run, step, ownerId, promptId } = claim;
    switch (run.step) {
      case 'validate_prompt':
        await this.checkpoints.checkPrompt(claim);
        return { kind: 'complete' };
      case 'prepare_artifact': {
        const draftExecutionId = await this.checkpoints.successfulExecution(run.id);
        if (
          !draftExecutionId ||
          !isMarkdownArtifact(await this.execution.store.getDetail(ownerId, draftExecutionId))
        )
          return { kind: 'failed', errorCode: 'INVALID_ARTIFACT', retryable: false };
        return { kind: 'complete', draftExecutionId };
      }
      case 'approval':
        return { kind: 'pending' };
      case 'execute_prompt': {
        const { service, store } = this.execution;
        const prepared = step.executionId
          ? null
          : await service.prepare(
              ownerId,
              promptId,
              `workflow:${run.id}:${run.generation}:${step.attempts}`,
              {
                versionNumber: 1,
                provider: run.provider,
                modelId: run.modelId,
                stream: false,
                variables: {},
              },
            );
        const executionId = prepared?.executionId ?? step.executionId!;
        if (prepared && !(await this.checkpoints.bindExecution(claim, executionId))) {
          // A newly reserved execution can race cancellation before it is attached to the step.
          if (prepared.created) await store.requestCancel(ownerId, executionId);
          return { kind: 'pending' };
        }
        const deadline = AbortSignal.timeout(Math.max(1, run.deadlineAt.getTime() - Date.now()));
        const detail = prepared?.created
          ? await service.run(prepared, AbortSignal.any([signal, deadline]))
          : await store.getDetail(ownerId, executionId);
        switch (detail.status) {
          case 'pending':
          case 'running':
            return { kind: 'pending' };
          case 'succeeded':
            return { kind: 'complete' };
          case 'cancelled':
            return {
              kind: 'failed',
              executionFinished: true,
              ...classifyStepFailure(signal.aborted ? 'PROVIDER_TIMEOUT' : 'EXECUTION_CANCELLED'),
            };
          case 'failed':
            return {
              kind: 'failed',
              executionFinished: true,
              ...classifyStepFailure(
                detail.error?.code,
                !detail.partial && !detail.usage && detail.error?.retryable,
              ),
            };
        }
      }
    }
  }
}
