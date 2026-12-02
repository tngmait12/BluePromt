import type { NormalizedAIUsage } from '@/modules/ai-execution/domain/provider-port';

export function ExecutionUsage({ usage }: { usage: NormalizedAIUsage | null }) {
  const value = (count: number | null) =>
    count === null ? 'Chưa có dữ liệu' : count.toLocaleString('vi-VN');
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-muted-foreground">Token đầu vào</dt>
        <dd>{value(usage?.inputTokens ?? null)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Token đầu ra</dt>
        <dd>{value(usage?.outputTokens ?? null)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Tổng token</dt>
        <dd>
          {value(usage?.totalTokens ?? null)}
          {usage?.totalSource === 'derived' && ' (cộng từ số liệu provider)'}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Chi phí</dt>
        <dd>Chưa có cấu hình giá xác minh</dd>
      </div>
      {usage?.cacheReadTokens !== undefined && (
        <div>
          <dt className="text-muted-foreground">Token đọc từ cache</dt>
          <dd>{value(usage.cacheReadTokens)}</dd>
        </div>
      )}
      {usage?.cacheWriteTokens !== undefined && (
        <div>
          <dt className="text-muted-foreground">Token ghi vào cache</dt>
          <dd>{value(usage.cacheWriteTokens)}</dd>
        </div>
      )}
      {usage?.reasoningTokens !== undefined && (
        <div>
          <dt className="text-muted-foreground">Token suy luận</dt>
          <dd>{value(usage.reasoningTokens)}</dd>
        </div>
      )}
    </dl>
  );
}
