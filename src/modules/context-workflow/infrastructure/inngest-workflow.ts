import 'server-only';
import { cron, Inngest } from 'inngest';
import { createExecutionRuntime } from '@/modules/ai-execution/infrastructure/execution-runtime';
import { DurableWorkflowRunner } from '../application/durable-workflow-runner';
import { DrizzleDurableWorkflow } from './drizzle-durable-workflow';
import { inngestLocalMode } from './durable-workflow-config';

export const inngest = new Inngest({
  id: 'promptforge',
  isDev: inngestLocalMode(),
  aiMetadata: false,
  // Each SDK step stays within the host function duration on its own.
  checkpointing: false,
});

export const dispatchWorkflows = inngest.createFunction(
  { id: 'dispatch-phase-workflows-v1', retries: 2, triggers: [cron('* * * * *')] },
  async ({ step }) => {
    const due = await step.run('due-runs', async () => {
      try {
        return await new DrizzleDurableWorkflow().due(8);
      } catch {
        throw new Error('Workflow scheduler database unavailable');
      }
    });
    await Promise.all(
      due.map(async (id) => {
        for (let index = 0; index < 3; index++) {
          const progressed = await step.run(`advance-${id}-${index}`, async () => {
            try {
              const runner = new DurableWorkflowRunner(
                new DrizzleDurableWorkflow(),
                createExecutionRuntime(),
              );
              return await runner.tick(id, AbortSignal.timeout(55_000));
            } catch {
              throw new Error('Workflow checkpoint unavailable');
            }
          });
          if (!progressed) break;
        }
      }),
    );
  },
);
