import 'server-only';
import { VercelAISDKAdapter } from '@/modules/ai-execution/infrastructure/vercel-ai-adapter';
import { SpecificationService } from '../application/specification-service';
import { idSchema, parseWorkspaceInput, workspaceNotFound } from '../domain/workspace-contract';
import { specificationIdempotencyKey } from '../domain/specification-contract';
import {
  DrizzleSpecificationRepository,
  type SpecificationActor,
} from './drizzle-specification-repository';
import { workspaceRoute } from './workspace-http';

type Params = { projectId: string; documentId?: string };
type RouteContext = {
  actor: SpecificationActor;
  documentId?: string;
  repository: DrizzleSpecificationRepository;
};

export function specificationRoute(
  params: Params,
  handler: (context: RouteContext) => Promise<unknown>,
) {
  return workspaceRoute((actorId) =>
    handler({
      actor: { actorId, projectId: parseWorkspaceInput(idSchema, params.projectId) },
      documentId:
        params.documentId === undefined
          ? undefined
          : parseWorkspaceInput(idSchema, params.documentId),
      repository: new DrizzleSpecificationRepository(),
    }),
  );
}

export function specificationMutation(
  request: Request,
  params: Params,
  handler: (
    context: RouteContext & {
      run: (
        actor: SpecificationActor,
        command: Parameters<SpecificationService['execute']>[1],
      ) => Promise<unknown>;
      target: (input: { expectedVersionNumber: number }) => {
        documentId: string;
        expectedVersionNumber: number;
      };
    },
  ) => Promise<unknown>,
) {
  return specificationRoute(params, (context) => {
    const key = parseWorkspaceInput(
      specificationIdempotencyKey,
      request.headers.get('Idempotency-Key'),
    );
    const service = new SpecificationService(context.repository, new VercelAISDKAdapter());
    return handler({
      ...context,
      run: (actor, command) => service.execute(actor, command, key, request.signal),
      target: ({ expectedVersionNumber }) => ({
        documentId: context.documentId ?? workspaceNotFound(),
        expectedVersionNumber,
      }),
    });
  });
}
