import { workflowRoute } from '@/modules/context-workflow/infrastructure/workflow-http';
type Context = { params: Promise<{ projectId: string }> };
export async function GET(_request: Request, { params }: Context) {
  return workflowRoute((await params).projectId, (service, actor) => service.read(actor));
}
export async function POST(request: Request, { params }: Context) {
  return workflowRoute(
    (await params).projectId,
    async (service, actor) => service.generate(actor, await request.json().catch(() => null)),
    201,
  );
}
export async function PATCH(request: Request, { params }: Context) {
  return workflowRoute((await params).projectId, async (service, actor) =>
    service.edit(actor, await request.json().catch(() => null)),
  );
}
