import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const mockGetUser = vi.fn();

vi.mock('@/infrastructure/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

import { AppError } from '@/shared/errors/app-error';
import { assertResourceOwnership, requireAuthenticatedUser } from './auth-guards';

describe('auth-guards', () => {
  it('rejects unauthenticated requests with 401 AUTH_REQUIRED', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
      statusCode: 401,
    });
  });

  it('returns authenticated actor when Supabase getUser succeeds', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          id: 'user-a-uuid',
          email: 'usera@example.com',
          user_metadata: { full_name: 'User A' },
        },
      },
      error: null,
    });

    const actor = await requireAuthenticatedUser();
    expect(actor).toEqual({
      userId: 'user-a-uuid',
      email: 'usera@example.com',
      displayName: 'User A',
    });
  });

  it('blocks User A from accessing User B resources (403 FORBIDDEN_RESOURCE)', () => {
    expect(() => assertResourceOwnership('user-a-uuid', 'user-b-uuid')).toThrow(AppError);

    try {
      assertResourceOwnership('user-a-uuid', 'user-b-uuid');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('FORBIDDEN_RESOURCE');
      expect((error as AppError).statusCode).toBe(403);
    }
  });

  it('allows owner to access their own resource', () => {
    expect(() => assertResourceOwnership('user-a-uuid', 'user-a-uuid')).not.toThrow();
  });
});
