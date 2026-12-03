import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { workflowRoute } from '@/modules/context-workflow/infrastructure/workflow-http';
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string; phaseId: string }> },
) {
  const { projectId, phaseId } = await params;
  return workflowRoute(projectId, (service, actor) =>
    service.checkPromptPrerequisites(actor, parseWorkspaceInput(idSchema, phaseId)),
  );
}
