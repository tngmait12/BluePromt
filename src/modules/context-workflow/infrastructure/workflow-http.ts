import 'server-only';
import { idSchema, parseWorkspaceInput } from '@/modules/workspace/domain/workspace-contract';
import { workspaceRoute } from '@/modules/workspace/infrastructure/workspace-http';
import { WorkflowService } from '../application/workflow-service';
import type { WorkflowActor } from '../domain/workflow-contract';
import { DrizzleWorkflowRepository } from './drizzle-workflow-repository';

export function workflowRoute<T>(
  projectId: string,
  handler: (service: WorkflowService, actor: WorkflowActor) => Promise<T>,
  status = 200,
) {
  return workspaceRoute(
    (actorId) =>
      handler(new WorkflowService(new DrizzleWorkflowRepository()), {
        actorId,
        projectId: parseWorkspaceInput(idSchema, projectId),
      }),
    status,
  );
}
