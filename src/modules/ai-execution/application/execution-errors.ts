import { AppError } from '@/shared/errors/app-error';
import type { ExecutionError } from '../domain/execution-contract';

export function missingExecutionResource() {
  return new AppError({
    code: 'RESOURCE_NOT_FOUND',
    statusCode: 404,
    message: 'The prompt, version, or execution could not be found.',
  });
}

export function describeExecutionError(code: string): ExecutionError {
  const actions: Record<string, [string, boolean]> = {
    PREREQUISITE_NOT_MET: [
      'Đầu vào hoặc prerequisite của phase đã thay đổi. Hãy kiểm tra roadmap và tạo phase prompt mới.',
      false,
    ],
    PROVIDER_RATE_LIMIT: ['Provider đang giới hạn tốc độ. Hãy đợi hoặc chọn provider khác.', true],
    PROVIDER_QUOTA_EXCEEDED: [
      'Tài khoản provider đã hết quota. Hãy chọn provider khác hoặc liên hệ quản trị.',
      false,
    ],
    PROVIDER_AUTH_ERROR: [
      'Provider từ chối xác thực. Hãy chọn provider khác hoặc báo quản trị kiểm tra cấu hình.',
      false,
    ],
    PROVIDER_PERMISSION_DENIED: [
      'Tài khoản provider không có quyền dùng model này. Hãy chọn model khác.',
      false,
    ],
    PROVIDER_INVALID_REQUEST: [
      'Provider từ chối request. Hãy kiểm tra dữ liệu đầu vào hoặc chọn model khác.',
      false,
    ],
    PROVIDER_TIMEOUT: [
      'Lượt chạy quá thời gian chờ. Hãy kiểm tra kết quả đã lưu hoặc chạy một lượt mới.',
      true,
    ],
    INVALID_AI_OUTPUT: [
      'Provider không trả kết quả văn bản hợp lệ. Hãy thử lại hoặc đổi model.',
      true,
    ],
    CONTENT_FILTERED: [
      'Provider đã lọc nội dung. Hãy xem lại prompt và thử với phiên bản đã chỉnh sửa.',
      false,
    ],
    PROVIDER_UNAVAILABLE: [
      'Provider hiện không khả dụng. Hãy thử lại sau hoặc chọn provider khác.',
      true,
    ],
    INTERNAL_ERROR: [
      'Lượt chạy gặp lỗi hệ thống. Hãy mở lịch sử để kiểm tra trạng thái trước khi chạy lại.',
      true,
    ],
  };
  const [message, retryable] = actions[code] ?? actions.PROVIDER_UNAVAILABLE!;
  return { code, message, retryable };
}
