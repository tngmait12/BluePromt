import 'server-only';
import type { z } from 'zod/v4';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';
import { parseWorkspaceInput } from '../domain/workspace-contract';
import { createWorkspaceRuntime } from './workspace-runtime';

export async function readWorkspaceBody<T extends z.ZodType>(request: Request, schema: T) {
  return parseWorkspaceInput(schema, await request.json().catch(() => null));
}

export async function workspaceRoute<T>(
  handler: (actorId: string, runtime: ReturnType<typeof createWorkspaceRuntime>) => Promise<T>,
  status = 200,
) {
  try {
    const actor = await requireAuthenticatedUser();
    return jsonSuccess(await handler(actor.userId, createWorkspaceRuntime()), status);
  } catch (error) {
    return jsonError(error);
  }
}
