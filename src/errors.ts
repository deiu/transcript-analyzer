// src/errors.ts
export abstract class AppError extends Error {
  abstract readonly code: string;
  abstract readonly status: number;
  // message on AppError subclasses is safe to expose; cause stays internal.
}

export class ValidationError extends AppError {
  readonly code = 'invalid_request';
  readonly status = 400;
}

export class PayloadTooLargeError extends AppError {
  readonly code = 'payload_too_large';
  readonly status = 413;
}

export class UpstreamError extends AppError {
  readonly code = 'upstream_error';
  readonly status = 502;
}

export class TimeoutError extends AppError {
  readonly code = 'upstream_timeout';
  readonly status = 504;
}

export interface SafeErrorBody {
  error: { code: string; message: string };
}

export function toSafeBody(err: unknown): { status: number; body: SafeErrorBody } {
  if (err instanceof AppError) {
    return { status: err.status, body: { error: { code: err.code, message: err.message } } };
  }
  // Unknown errors get a fixed message: their own message might leak internals.
  return { status: 500, body: { error: { code: 'internal_error', message: 'internal server error' } } };
}
