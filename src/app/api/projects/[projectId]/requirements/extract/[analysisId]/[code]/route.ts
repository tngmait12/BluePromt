import {
  draftCodeSchema,
  idSchema,
  parseWorkspaceInput,
  reviewRequirementSchema,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string; analysisId: string; code: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { projectId, analysisId, code } = await params;
    return repository.reviewRequirement(
      actorId,
      parseWorkspaceInput(idSchema, projectId),
      parseWorkspaceInput(idSchema, analysisId),
      parseWorkspaceInput(draftCodeSchema, code),
      await readWorkspaceBody(request, reviewRequirementSchema),
    );
  });
}
