import {
  decisionCreateSchema,
  idSchema,
  parseWorkspaceInput,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) =>
    repository.listDecisions(actorId, parseWorkspaceInput(idSchema, (await params).projectId)),
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(
    async (actorId, { repository }) => ({
      decision: await repository.createDecision(
        actorId,
        parseWorkspaceInput(idSchema, (await params).projectId),
        await readWorkspaceBody(request, decisionCreateSchema),
      ),
    }),
    201,
  );
}
