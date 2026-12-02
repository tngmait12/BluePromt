import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { workspaceRoute } from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string; documentId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { projectId, documentId } = await params;
    return repository.getDocument(
      actorId,
      parseWorkspaceInput(idSchema, projectId),
      parseWorkspaceInput(idSchema, documentId),
    );
  });
}
