import { describe, expect, it } from 'vitest';
import { computeVersionDiff, formatSafePromptExport } from './lifecycle-schemas';

describe('lifecycle-schemas helpers', () => {
  it('computes line and variable diff between two prompt versions', () => {
    const diff = computeVersionDiff(
      {
        versionNumber: 1,
        content: 'Line A\nLine B {{old_var}}',
        variablesSchema: [{ name: 'old_var', description: 'Old', required: true }],
      },
      {
        versionNumber: 2,
        content: 'Line A\nLine C {{new_var}}',
        variablesSchema: [{ name: 'new_var', description: 'New', required: true }],
      },
    );

    expect(diff.contentChanged).toBe(true);
    expect(diff.variablesAdded).toEqual(['new_var']);
    expect(diff.variablesRemoved).toEqual(['old_var']);
    expect(diff.lines.some((l) => l.type === 'removed' && l.text.includes('Line B'))).toBe(true);
    expect(diff.lines.some((l) => l.type === 'added' && l.text.includes('Line C'))).toBe(true);
  });

  it('exports Markdown and JSON without secrets or internal system prompt', () => {
    const base = {
      id: 'p-1',
      title: 'Release Notes',
      description: 'Generate release summary',
      taskType: 'writing',
      versionNumber: 2,
      sourceType: 'manual',
      changeSummary: 'Added constraints',
      content: 'Summarize {{commits}} in Vietnamese.',
      variables: [{ name: 'commits', description: 'Git commits', required: true }],
      tags: ['release', 'docs'],
      createdAt: '2026-12-02T00:00:00.000Z',
    };

    const md = formatSafePromptExport('markdown', base);
    expect(md).toContain('# Release Notes');
    expect(md).toContain('`v2` (manual)');
    expect(md).toContain('`release`');
    expect(md).not.toContain('OPENAI_API_KEY');
    expect(md).not.toContain('<untrusted_user_content>');

    const json = JSON.parse(formatSafePromptExport('json', base));
    expect(json.versionNumber).toBe(2);
    expect(json.systemPrompt).toBeUndefined();
  });
});
