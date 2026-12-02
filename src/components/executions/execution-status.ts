import type { ExecutionStatus } from '@/modules/ai-execution/domain/execution-contract';

export const statusLabels: Record<ExecutionStatus, string> = {
  pending: 'Đang chờ',
  running: 'Đang chạy',
  succeeded: 'Hoàn thành',
  failed: 'Thất bại',
  cancelled: 'Đã hủy',
};
