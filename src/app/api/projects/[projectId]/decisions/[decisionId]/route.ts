import {
  decisionUpdateSchema,
  idSchema,
  parseWorkspaceInput,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string; decisionId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { projectId, decisionId } = await params;
    return {
      decision: await repository.updateDecision(
        actorId,
        parseWorkspaceInput(idSchema, projectId),
        parseWorkspaceInput(idSchema, decisionId),
        await readWorkspaceBody(request, decisionUpdateSchema),
      ),
    };
  });
}
