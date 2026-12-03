import { IdempotencyKeySchema } from '@/modules/ai-execution/domain/execution-contract';
import { workflowCommandSchema } from '@/modules/context-workflow/domain/durable-workflow';
import { DrizzleDurableWorkflow } from '@/modules/context-workflow/infrastructure/drizzle-durable-workflow';
import { durableWorkflowsEnabled } from '@/modules/context-workflow/infrastructure/durable-workflow-config';
import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { workspaceRoute } from '@/modules/workspace/infrastructure/workspace-http';
import { AppError } from '@/shared/errors/app-error';

type Params = { params: Promise<{ projectId: string; phaseId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { projectId, phaseId } = await params;
  return workspaceRoute(async (actorId) => ({
    enabled: durableWorkflowsEnabled(),
    runs: await new DrizzleDurableWorkflow().list(
      { actorId, projectId: parseWorkspaceInput(idSchema, projectId) },
      parseWorkspaceInput(idSchema, phaseId),
    ),
  }));
}

export async function POST(request: Request, { params }: Params) {
  const { projectId, phaseId } = await params;
  return workspaceRoute(async (actorId) => {
    const actor = { actorId, projectId: parseWorkspaceInput(idSchema, projectId) };
    const phase = parseWorkspaceInput(idSchema, phaseId);
    const input = parseWorkspaceInput(
      workflowCommandSchema,
      await request.json().catch(() => null),
    );
    const workflows = new DrizzleDurableWorkflow();
    if (input.action !== 'cancel' && !durableWorkflowsEnabled())
      throw new AppError({
        code: 'PROVIDER_UNAVAILABLE',
        statusCode: 503,
        message: 'Workflow nền chưa được cấu hình.',
      });
    if (input.action !== 'start') return workflows.command(actor, phase, input);
    const key = parseWorkspaceInput(IdempotencyKeySchema, request.headers.get('Idempotency-Key'));
    return workflows.start(actor, phase, key, input);
  }, 202);
}
