import { serve } from 'inngest/next';
import {
  dispatchWorkflows,
  inngest,
} from '@/modules/context-workflow/infrastructure/inngest-workflow';
import { durableWorkflowsEnabled } from '@/modules/context-workflow/infrastructure/durable-workflow-config';

export const runtime = 'nodejs';
export const maxDuration = 60;

function handlers() {
  return durableWorkflowsEnabled()
    ? serve({ client: inngest, functions: [dispatchWorkflows], enableUnauthedSync: false })
    : null;
}

export async function GET(...args: Parameters<ReturnType<typeof serve>['GET']>) {
  return handlers()?.GET(...args) ?? new Response(null, { status: 404 });
}

export async function POST(...args: Parameters<ReturnType<typeof serve>['POST']>) {
  return handlers()?.POST(...args) ?? new Response(null, { status: 404 });
}

export async function PUT(...args: Parameters<ReturnType<typeof serve>['PUT']>) {
  return handlers()?.PUT(...args) ?? new Response(null, { status: 404 });
}
