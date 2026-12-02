import {
  parseWorkspaceInput,
  projectCreateSchema,
  projectListStatusSchema,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(request: Request) {
  return workspaceRoute(async (actorId, { repository }) => ({
    projects: await repository.listProjects(
      actorId,
      parseWorkspaceInput(
        projectListStatusSchema,
        new URL(request.url).searchParams.get('status') ?? undefined,
      ),
    ),
  }));
}

export async function POST(request: Request) {
  return workspaceRoute(
    async (actorId, { service }) => ({
      project: await service.createProject(
        actorId,
        await readWorkspaceBody(request, projectCreateSchema),
      ),
    }),
    201,
  );
}
