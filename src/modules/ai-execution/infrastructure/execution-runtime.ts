import 'server-only';
import { ExecutionService } from '../application/execution-service';
import { DrizzleExecutionRepository } from './drizzle-execution-repository';
import { isProviderConfigured } from './provider-factory';
import { VercelAISDKAdapter } from './vercel-ai-adapter';

export function createExecutionRuntime() {
  const store = new DrizzleExecutionRepository();
  return {
    store,
    service: new ExecutionService(store, new VercelAISDKAdapter(), isProviderConfigured),
  };
}
