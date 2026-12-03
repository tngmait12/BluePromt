import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { workflowRoute } from '@/modules/context-workflow/infrastructure/workflow-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string; phaseId: string }> },
) {
  const { projectId, phaseId } = await params;
  return workflowRoute(projectId, (service, actor) =>
    service.readPhase(actor, parseWorkspaceInput(idSchema, phaseId)),
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string; phaseId: string }> },
) {
  const { projectId, phaseId } = await params;
  return workflowRoute(projectId, async (service, actor) =>
    service.mutatePhase(
      actor,
      parseWorkspaceInput(idSchema, phaseId),
      await request.json().catch(() => null),
    ),
  );
}
