export type ErrorCode =
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN_RESOURCE'
  | 'RESOURCE_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'INVALID_DEPENDENCY_CYCLE'
  | 'CONFLICT_STATE'
  | 'PREREQUISITE_NOT_MET'
  | 'MODEL_CAPABILITY_MISMATCH'
  | 'QUOTA_EXCEEDED'
  | 'PROVIDER_QUOTA_EXCEEDED'
  | 'PROVIDER_AUTH_ERROR'
  | 'PROVIDER_PERMISSION_DENIED'
  | 'PROVIDER_INVALID_REQUEST'
  | 'INVALID_AI_OUTPUT'
  | 'CONTENT_FILTERED'
  | 'PROVIDER_RATE_LIMIT'
  | 'INVALID_AI_STRUCTURED_OUTPUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_TIMEOUT'
  | 'INTERNAL_ERROR';

export interface ErrorDetail {
  field: string;
  issue: string;
}

export interface SerializedErrorEnvelope {
  ok: false;
  requestId: string;
  error: {
    code: ErrorCode;
    message: string;
    retryable: boolean;
    details?: ErrorDetail[];
  };
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly details?: ErrorDetail[];

  constructor(params: {
    code: ErrorCode;
    message: string;
    statusCode: number;
    retryable?: boolean;
    details?: ErrorDetail[];
    cause?: unknown;
  }) {
    super(params.message, { cause: params.cause });
    this.name = 'AppError';
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.retryable = params.retryable ?? false;
    this.details = params.details;
  }

  public toEnvelope(requestId: string): SerializedErrorEnvelope {
    return {
      ok: false,
      requestId,
      error: {
        code: this.code,
        message: this.message,
        retryable: this.retryable,
        ...(this.details && this.details.length > 0 ? { details: this.details } : {}),
      },
    };
  }
}

export function normalizeUnknownError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  return new AppError({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred.',
    statusCode: 500,
    retryable: false,
    cause: error,
  });
}
