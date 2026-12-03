import { specificationRoute } from '@/modules/workspace/infrastructure/specification-http';

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string; documentId: string }> },
) {
  const params = await context.params;
  return specificationRoute(params, ({ actor, documentId, repository }) =>
    new URL(request.url).searchParams.get('summary') === '1'
      ? repository.versionSummaries(actor, documentId!)
      : repository.versions(actor, documentId!),
  );
}
