import { listEnabledProviders } from '@/modules/ai-execution/domain/provider-registry';
import { isProviderConfigured } from '@/modules/ai-execution/infrastructure/provider-factory';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAuthenticatedUser();

    // Never expose secretEnvVarName or actual API keys to clients
    const providers = listEnabledProviders().map((p) => ({
      slug: p.slug,
      displayName: p.displayName,
      configured: isProviderConfigured(p.slug),
      capabilities: p.capabilities,
    }));

    return jsonSuccess({ providers });
  } catch (error) {
    return jsonError(error);
  }
}
