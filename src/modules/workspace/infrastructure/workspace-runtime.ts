import 'server-only';
import { VercelAISDKAdapter } from '@/modules/ai-execution/infrastructure/vercel-ai-adapter';
import { RequirementAnalyzer } from '../application/requirement-analyzer';
import { WorkspaceService } from '../application/workspace-service';
import { DrizzleWorkspaceRepository } from './drizzle-workspace-repository';

export function createWorkspaceRuntime() {
  const repository = new DrizzleWorkspaceRepository();
  return {
    repository,
    service: new WorkspaceService(repository, new RequirementAnalyzer(new VercelAISDKAdapter())),
  };
}
