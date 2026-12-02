import { plannerRequirementSchema } from '@/modules/workspace/domain/project-planner';
import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) =>
    repository.getWorkspace(actorId, parseWorkspaceInput(idSchema, (await params).projectId)),
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(
    async (actorId, { repository }) => ({
      requirement: await repository.saveRequirement(
        actorId,
        parseWorkspaceInput(idSchema, (await params).projectId),
        await readWorkspaceBody(request, plannerRequirementSchema),
      ),
    }),
    201,
  );
}
