import { generateSpecificationRequest } from '@/modules/workspace/domain/specification-contract';
import { readWorkspaceBody } from '@/modules/workspace/infrastructure/workspace-http';
import { specificationMutation } from '@/modules/workspace/infrastructure/specification-http';

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  return specificationMutation(request, await context.params, async ({ actor, run }) => {
    const input = await readWorkspaceBody(request, generateSpecificationRequest);
    return run(actor, {
      action: 'generate',
      docType: input.docType,
      locale: input.locale,
      target: input.documentId
        ? { documentId: input.documentId, expectedVersionNumber: input.expectedVersionNumber! }
        : null,
    });
  });
}
