import { workflowRoute } from '@/modules/context-workflow/infrastructure/workflow-http';
import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string; phaseId: string }> },
) {
  const { projectId, phaseId } = await params;
  return workflowRoute(
    projectId,
    async (service, actor) =>
      service.generatePhasePrompt(
        actor,
        parseWorkspaceInput(idSchema, phaseId),
        await request.json().catch(() => null),
      ),
    201,
  );
}
