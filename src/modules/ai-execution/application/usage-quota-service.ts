import { AppError } from '@/shared/errors/app-error';
import type { QuotaSnapshot } from '../domain/execution-contract';
import type { NormalizedAIUsage } from '../domain/provider-port';

export function quotaWindows(now: Date) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  return {
    dayStart: new Date(Date.UTC(year, month, day)),
    dayEnd: new Date(Date.UTC(year, month, day + 1)),
    monthStart: new Date(Date.UTC(year, month, 1)),
    monthEnd: new Date(Date.UTC(year, month + 1, 1)),
  };
}

export function checkExecutionQuota(quota: QuotaSnapshot, requestedTokens: number) {
  if (quota.dailyRequestsUsed >= quota.dailyRequestLimit) {
    throw new AppError({
      code: 'QUOTA_EXCEEDED',
      statusCode: 429,
      message: 'Bạn đã hết lượt chạy trong ngày. Hãy thử lại sau khi quota ngày được làm mới.',
    });
  }
  if (quota.monthlyTokensAccounted + requestedTokens > quota.monthlyTokenLimit) {
    throw new AppError({
      code: 'QUOTA_EXCEEDED',
      statusCode: 429,
      message: 'Ngân sách token tháng còn lại không đủ cho lượt chạy này.',
    });
  }

  return (
    quota.dailyRequestsUsed + 1 >= quota.dailyRequestLimit * 0.8 ||
    quota.monthlyTokensAccounted + requestedTokens >= quota.monthlyTokenLimit * 0.8
  );
}

export function reconcileExecutionTokens(
  reservation: number,
  usage: NormalizedAIUsage | null,
  dispatched: boolean,
) {
  if (!dispatched) return 0;
  const known = usage?.totalTokens;
  if (known !== null && known !== undefined && known <= 2_147_483_647) return known;
  return Math.max(reservation, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0);
}
