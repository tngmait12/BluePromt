import type { PromptVariable } from './schemas';

export interface SavedPromptVersionRecord {
  promptId: string;
  versionId: string;
  versionNumber: number;
  title: string;
  taskType: string;
  content: string;
  systemPrompt: string | null;
  variablesSchema: PromptVariable[];
  createdAt: string;
}

export interface PromptRepositoryPort {
  saveNewVersion(
    actorUserId: string,
    input: {
      promptId?: string;
      title: string;
      description?: string | null;
      taskType: string;
      content: string;
      systemPrompt?: string | null;
      variablesSchema: PromptVariable[];
      analysisResult?: Record<string, unknown> | null;
      changeSummary?: string;
    },
  ): Promise<SavedPromptVersionRecord>;
}
