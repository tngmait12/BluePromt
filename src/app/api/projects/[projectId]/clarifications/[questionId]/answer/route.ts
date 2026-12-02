import {
  answerRequestSchema,
  idSchema,
  parseWorkspaceInput,
} from '@/modules/workspace/domain/workspace-contract';
import {
  readWorkspaceBody,
  workspaceRoute,
} from '@/modules/workspace/infrastructure/workspace-http';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string; questionId: string }> },
) {
  return workspaceRoute(async (actorId, { repository }) => {
    const { projectId, questionId } = await params;
    return repository.answer(
      actorId,
      parseWorkspaceInput(idSchema, projectId),
      parseWorkspaceInput(idSchema, questionId),
      await readWorkspaceBody(request, answerRequestSchema),
    );
  });
}
