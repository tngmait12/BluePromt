import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { workspaceRoute } from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) =>
    repository.getProjectContext(actorId, parseWorkspaceInput(idSchema, (await params).projectId)),
  );
}
