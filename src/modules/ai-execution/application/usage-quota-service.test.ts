import { describe, expect, it } from 'vitest';
import { checkExecutionQuota, quotaWindows, reconcileExecutionTokens } from './usage-quota-service';

describe('execution quota', () => {
  it('resets independently at UTC day/month boundaries', () => {
    const window = quotaWindows(new Date('2026-12-31T23:59:59.999Z'));
    expect(window.dayStart.toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(window.monthStart.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(window.dayEnd.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(window.monthEnd.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('rejects exhausted request and token quotas and reports warning at threshold', () => {
    const quota = {
      dailyRequestLimit: 10,
      dailyRequestsUsed: 7,
      dailyResetsAt: '',
      monthlyTokenLimit: 10000,
      monthlyTokensAccounted: 5000,
      monthlyResetsAt: '',
    };
    expect(checkExecutionQuota(quota, 100)).toBe(true);
    expect(() => checkExecutionQuota({ ...quota, dailyRequestsUsed: 10 }, 100)).toThrow(
      /hết lượt chạy/,
    );
    expect(() => checkExecutionQuota(quota, 5001)).toThrow(/Ngân sách token/);
  });

  it('separates reported counts from unknown reservation and releases undispatched tokens', () => {
    expect(reconcileExecutionTokens(1000, null, true)).toBe(1000);
    expect(
      reconcileExecutionTokens(
        1000,
        { inputTokens: 30, outputTokens: null, totalTokens: null },
        true,
      ),
    ).toBe(1000);
    expect(
      reconcileExecutionTokens(1000, { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, true),
    ).toBe(0);
    expect(reconcileExecutionTokens(1000, null, false)).toBe(0);
  });
});
