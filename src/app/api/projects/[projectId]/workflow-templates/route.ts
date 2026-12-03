import { workflowRoute } from '@/modules/context-workflow/infrastructure/workflow-http';
type Context = { params: Promise<{ projectId: string }> };
export async function GET(_request: Request, { params }: Context) {
  return workflowRoute((await params).projectId, async (service, actor) => ({
    templates: (await service.read(actor)).templates,
  }));
}
export async function POST(request: Request, { params }: Context) {
  return workflowRoute(
    (await params).projectId,
    async (service, actor) => service.createTemplate(actor, await request.json().catch(() => null)),
    201,
  );
}
