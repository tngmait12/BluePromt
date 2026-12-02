import { describe, expect, it } from 'vitest';
import { isProtectedPagePath } from './middleware';

describe('Supabase route protection', () => {
  it('identifies protected workspace and studio routes', () => {
    expect(isProtectedPagePath('/dashboard')).toBe(true);
    expect(isProtectedPagePath('/projects/123')).toBe(true);
    expect(isProtectedPagePath('/prompts/abc/versions')).toBe(true);
    expect(isProtectedPagePath('/settings/usage')).toBe(true);
  });

  it('keeps public routes accessible', () => {
    expect(isProtectedPagePath('/')).toBe(false);
    expect(isProtectedPagePath('/auth')).toBe(false);
    expect(isProtectedPagePath('/api/health')).toBe(false);
  });
});
