import { projectCreateSchema } from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function GET() {
  return workspaceRoute(async (actorId, { repository }) => ({
    projects: await repository.listProjects(actorId),
  }));
}

export async function POST(request: Request) {
  return workspaceRoute(
    async (actorId, { repository }) => ({
      project: await repository.createProject(
        actorId,
        await readWorkspaceBody(request, projectCreateSchema),
      ),
    }),
    201,
  );
}
