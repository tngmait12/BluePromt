import 'server-only';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { normalizeUnknownError } from '@/shared/errors/app-error';
import { serverLogger } from '@/shared/logging/logger';

export function jsonSuccess<T>(data: T, status = 200, requestId = randomUUID()) {
  return NextResponse.json(
    {
      ok: true,
      requestId,
      data,
    },
    {
      status,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export function jsonError(error: unknown, requestId = randomUUID()) {
  const appError = normalizeUnknownError(error);
  if (appError.statusCode >= 500) {
    serverLogger.error('Unhandled API error', {
      requestId,
      errorCode: appError.code,
    });
  }

  return NextResponse.json(appError.toEnvelope(requestId), {
    status: appError.statusCode,
    headers: { 'Cache-Control': 'no-store' },
  });
}
