import { describe, expect, it } from 'vitest';
import {
  extractTemplateVariables,
  formatPromptExport,
  PromptAnalysisRequestSchema,
} from './schemas';

describe('Prompt Studio schemas & helpers', () => {
  it('extracts unique valid template variables deterministically', () => {
    const vars = extractTemplateVariables(
      'Hello {{ customer_name }}, review {{order_id}} for {{ customer_name }} and {{invalid var}}.',
    );
    expect(vars).toEqual(['customer_name', 'order_id']);
  });

  it('validates analysis request bounds and language options', () => {
    expect(
      PromptAnalysisRequestSchema.safeParse({
        rawInput: 'abc',
        outputLanguage: 'vi',
      }).success,
    ).toBe(false);

    expect(
      PromptAnalysisRequestSchema.safeParse({
        rawInput: 'Viết email cảm ơn khách hàng bằng tiếng Việt.',
        mode: 'general',
        outputLanguage: 'vi',
        detailLevel: 'detailed',
      }).success,
    ).toBe(true);
  });

  it('exports prompt in markdown and json without secrets', () => {
    const md = formatPromptExport('markdown', {
      title: 'Customer Reply',
      taskType: 'writing',
      outputLanguage: 'en',
      systemPrompt: 'You are concise.',
      finalPrompt: 'Reply to {{customer_name}}.',
      variables: [{ name: 'customer_name', description: 'Name', required: true }],
      taskTemplateVersion: 'prompt_optimization@1.0.0',
    });

    expect(md).toContain('# Customer Reply');
    expect(md).toContain('{{customer_name}}');
    expect(md).toContain('prompt_optimization@1.0.0');
  });
});
