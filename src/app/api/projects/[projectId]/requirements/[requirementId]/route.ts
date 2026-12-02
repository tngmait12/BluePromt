import { requirementFieldsSchema } from '@/modules/workspace/domain/analysis-schemas';
import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string; requirementId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { projectId, requirementId } = await params;
    const input = await readWorkspaceBody(request, requirementFieldsSchema);
    return {
      requirement: await repository.saveRequirement(
        actorId,
        parseWorkspaceInput(idSchema, projectId),
        input,
        parseWorkspaceInput(idSchema, requirementId),
      ),
    };
  });
}
