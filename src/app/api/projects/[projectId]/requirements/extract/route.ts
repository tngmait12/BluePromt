import {
  extractRequestSchema,
  idSchema,
  parseWorkspaceInput,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { service }) =>
    service.extract(
      actorId,
      parseWorkspaceInput(idSchema, (await params).projectId),
      await readWorkspaceBody(request, extractRequestSchema),
      request.signal,
    ),
  );
}
