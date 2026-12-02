import {
  continueRequestSchema,
  idSchema,
  parseWorkspaceInput,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { analysisId, useDefaults } = await readWorkspaceBody(request, continueRequestSchema);
    return repository.continueAnalysis(
      actorId,
      parseWorkspaceInput(idSchema, (await params).projectId),
      analysisId,
      useDefaults,
    );
  });
}
