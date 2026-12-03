import {
  editSpecificationRequest,
  specificationSectionKey,
} from '@/modules/workspace/domain/specification-contract';
import { parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { readWorkspaceBody } from '@/modules/workspace/infrastructure/workspace-http';
import { specificationMutation } from '@/modules/workspace/infrastructure/specification-http';

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string; documentId: string; sectionKey: string }> },
) {
  const params = await context.params;
  return specificationMutation(request, params, async ({ actor, run, target }) => {
    const input = await readWorkspaceBody(request, editSpecificationRequest);
    const key = parseWorkspaceInput(specificationSectionKey, params.sectionKey);
    return run(actor, {
      action: 'edit',
      target: target(input),
      section: { key, blocks: input.blocks },
    });
  });
}
