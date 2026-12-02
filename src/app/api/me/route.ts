import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const actor = await requireAuthenticatedUser();
    const profile = await getProfileWithPreferences(actor);
    return jsonSuccess(profile);
  } catch (error) {
    return jsonError(error);
  }
}
