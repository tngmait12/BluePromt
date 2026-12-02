import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/errors/app-error';
import { PromptLifecycleService, type PromptLifecycleRepositoryPort } from './prompt-lifecycle-service';

describe('PromptLifecycleService', () => {
  it('exports specific version in markdown/json and enforces ownership errors from repo', async () => {
    const repo: PromptLifecycleRepositoryPort = {
      getPromptWithVersions: vi.fn().mockResolvedValue({
        prompt: {
          id: 'p-1',
          title: 'Audit Prompt',
          description: null,
          taskType: 'analysis',
          latestVersionNumber: 2,
          isFavorite: true,
          archivedAt: null,
          tags: ['security'],
          updatedAt: '2026-12-02T00:00:00.000Z',
        },
        versions: [
          {
            id: 'v-2',
            promptId: 'p-1',
            versionNumber: 2,
            content: 'Analyze {{target}} v2',
            variablesSchema: [{ name: 'target', description: 'Target', required: true }],
            evaluationScore: null,
            sourceType: 'manual',
            changeSummary: 'Updated target',
            createdAt: '2026-12-02T01:00:00.000Z',
          },
          {
            id: 'v-1',
            promptId: 'p-1',
            versionNumber: 1,
            content: 'Analyze {{target}} v1',
            variablesSchema: [{ name: 'target', description: 'Target', required: true }],
            evaluationScore: null,
            sourceType: 'generated',
            changeSummary: 'Initial',
            createdAt: '2026-12-02T00:00:00.000Z',
          },
        ],
      }),
      restoreVersion: vi.fn(),
    };

    const service = new PromptLifecycleService(repo);
    const exported = await service.exportPrompt('user-a', 'p-1', 'json', 1);

    expect(exported.filename).toBe('audit-prompt-v1.json');
    const parsed = JSON.parse(exported.content);
    expect(parsed.versionNumber).toBe(1);
    expect(parsed.content).toBe('Analyze {{target}} v1');
  });

  it('propagates 403 FORBIDDEN_RESOURCE when accessing another user prompt', async () => {
    const repo: PromptLifecycleRepositoryPort = {
      getPromptWithVersions: vi.fn().mockRejectedValue(
        new AppError({
          code: 'FORBIDDEN_RESOURCE',
          message: 'Forbidden',
          statusCode: 403,
        }),
      ),
      restoreVersion: vi.fn(),
    };

    const service = new PromptLifecycleService(repo);
    await expect(service.exportPrompt('user-b', 'p-1', 'markdown')).rejects.toMatchObject({
      code: 'FORBIDDEN_RESOURCE',
      statusCode: 403,
    });
  });
});
