import {
  idSchema,
  parseWorkspaceInput,
  projectPatchSchema,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => ({
    project: await repository.getProject(
      actorId,
      parseWorkspaceInput(idSchema, (await params).projectId),
    ),
  }));
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { service }) => ({
    project: await service.updateProject(
      actorId,
      parseWorkspaceInput(idSchema, (await params).projectId),
      await readWorkspaceBody(request, projectPatchSchema),
    ),
  }));
}
