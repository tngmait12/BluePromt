import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function GET() {
  try {
    const actor = await requireAuthenticatedUser();
    const quota = await new DrizzleExecutionRepository().getQuota(actor.userId);
    // Retain the fields documented by the original quota contract.
    return jsonSuccess({
      ...quota,
      monthlyTokensUsed: quota.monthlyTokensAccounted,
      resetAt: quota.monthlyResetsAt,
    });
  } catch (error) {
    return jsonError(error);
  }
}
