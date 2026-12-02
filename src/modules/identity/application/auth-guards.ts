import 'server-only';
import { createSupabaseServerClient } from '@/infrastructure/supabase/server';
import { AppError } from '@/shared/errors/app-error';

export interface AuthenticatedActor {
  userId: string;
  email: string;
  displayName: string | null;
}

/**
 * Verifies the active Supabase user via `auth.getUser()` (server-verified JWT).
 * Throws `401 AUTH_REQUIRED` when unauthenticated.
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedActor> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Authentication is required to access this resource.',
      statusCode: 401,
    });
  }

  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    typeof meta?.full_name === 'string'
      ? meta.full_name
      : typeof meta?.name === 'string'
        ? meta.name
        : null;

  return {
    userId: user.id,
    email: user.email ?? '',
    displayName: rawName,
  };
}

/**
 * Enforces server-side resource ownership independent of UI hiding or RLS.
 */
export function assertResourceOwnership(
  actorUserId: string,
  resourceOwnerId: string | null | undefined,
): void {
  if (!resourceOwnerId || actorUserId !== resourceOwnerId) {
    throw new AppError({
      code: 'FORBIDDEN_RESOURCE',
      message: 'You do not have permission to access this resource.',
      statusCode: 403,
    });
  }
}
