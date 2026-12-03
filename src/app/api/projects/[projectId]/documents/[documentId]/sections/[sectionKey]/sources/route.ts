import { specificationRoute } from '@/modules/workspace/infrastructure/specification-http';
import {
  specificationSectionKey,
  specificationVersionNumber,
} from '@/modules/workspace/domain/specification-contract';
import { parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string; documentId: string; sectionKey: string }> },
) {
  const params = await context.params;
  return specificationRoute(params, ({ actor, documentId, repository }) =>
    repository.sectionEditingSources(
      actor,
      {
        documentId: documentId!,
        expectedVersionNumber: parseWorkspaceInput(
          specificationVersionNumber,
          new URL(request.url).searchParams.get('version'),
        ),
      },
      parseWorkspaceInput(specificationSectionKey, params.sectionKey),
    ),
  );
}
