import type { z } from 'zod/v4';
import type { AIStructuredRequest } from '@/modules/ai-execution/domain/provider-port';
import {
  getAITaskDefinition,
  type WorkspaceAITaskId,
} from '@/modules/ai-execution/domain/task-registry';
import { MockAIProviderAdapter } from '@/modules/ai-execution/infrastructure/mock-provider-adapter';

export function requirementFixtureProvider(outputs: Partial<Record<WorkspaceAITaskId, unknown>>) {
  const calls: { taskId: WorkspaceAITaskId; userContent: string; systemInstruction: string }[] = [];
  class FixtureProvider extends MockAIProviderAdapter {
    override async generateStructured<T extends z.ZodType>(request: AIStructuredRequest<T>) {
      const taskId = (Object.keys(outputs) as WorkspaceAITaskId[]).find(
        (key) => getAITaskDefinition(key).systemInstruction === request.systemInstruction,
      );
      if (!taskId) throw new Error('Unexpected Analyzer task in fixture');
      calls.push({
        taskId,
        userContent: request.userContent,
        systemInstruction: request.systemInstruction,
      });
      return new MockAIProviderAdapter({ structuredResponse: outputs[taskId] }).generateStructured(
        request,
      );
    }
  }
  return { provider: new FixtureProvider(), calls };
}
