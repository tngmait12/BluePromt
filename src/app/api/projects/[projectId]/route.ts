import {
  idSchema,
  parseWorkspaceInput,
  projectUpdateSchema,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { project } = await repository.getWorkspace(
      actorId,
      parseWorkspaceInput(idSchema, (await params).projectId),
    );
    return { project };
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => ({
    project: await repository.updateProject(
      actorId,
      parseWorkspaceInput(idSchema, (await params).projectId),
      await readWorkspaceBody(request, projectUpdateSchema),
    ),
  }));
}
