import { createSupabaseServerClient } from '@/infrastructure/supabase/server';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';
import { serverLogger } from '@/shared/logging/logger';

export async function POST() {
  try {
    const actor = await requireAuthenticatedUser();
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();

    serverLogger.info('User signed out', {
      userId: actor.userId,
      module: 'identity',
      eventType: 'user_logged_out',
    });

    return jsonSuccess({ loggedOut: true });
  } catch (error) {
    return jsonError(error);
  }
}
