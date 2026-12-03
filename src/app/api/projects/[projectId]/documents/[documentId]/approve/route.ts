import { expectedHead } from '@/modules/workspace/domain/specification-contract';
import { readWorkspaceBody } from '@/modules/workspace/infrastructure/workspace-http';
import { specificationMutation } from '@/modules/workspace/infrastructure/specification-http';

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string; documentId: string }> },
) {
  return specificationMutation(request, await context.params, async ({ actor, run, target }) => {
    const input = await readWorkspaceBody(request, expectedHead);
    return run(actor, { action: 'approve', target: target(input) });
  });
}
