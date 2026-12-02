import { NextRequest } from 'next/server';
import { MODEL_CATALOG, resolveEffectiveCapabilities } from '@/modules/ai-execution/domain/model-catalog';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireAuthenticatedUser();
    const providerFilter = request.nextUrl.searchParams.get('provider');
    const requireStructured = request.nextUrl.searchParams.get('supportsStructuredOutput') === 'true';

    const models = MODEL_CATALOG.filter((m) => m.lifecycleStatus !== 'sunset')
      .filter((m) => (!providerFilter ? true : m.provider === providerFilter))
      .map((m) => ({
        provider: m.provider,
        modelId: m.modelId,
        displayName: m.displayName,
        lifecycleStatus: m.lifecycleStatus,
        capabilities: resolveEffectiveCapabilities(m.provider, m.modelId) ?? m.capabilities,
        recommendedFor: m.recommendedFor,
      }))
      .filter((m) => (!requireStructured ? true : m.capabilities.supportsStructuredOutput));

    return jsonSuccess({ models });
  } catch (error) {
    return jsonError(error);
  }
}
