import { specificationRoute } from '@/modules/workspace/infrastructure/specification-http';
import { specificationVersionNumber } from '@/modules/workspace/domain/specification-contract';
import { parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';

export async function GET(
  _request: Request,
  context: { params: Promise<{ projectId: string; documentId: string; versionNumber: string }> },
) {
  const params = await context.params;
  return specificationRoute(params, ({ actor, documentId, repository }) =>
    repository.versions(
      actor,
      documentId!,
      parseWorkspaceInput(specificationVersionNumber, params.versionNumber),
    ),
  );
}
