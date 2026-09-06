import { ApiErrorCode, type ApiError, type ApiErrorItem } from '@devlink/contracts';

/**
 * A failed API call, normalised.
 *
 * Every non-2xx response from DevLink carries the same envelope, so the client
 * always knows the shape: a stable `code`, a human message, and optional
 * field-level `errors` that map straight onto form inputs.
 */
export class ApiRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly errors: ApiErrorItem[];
  readonly requestId?: string;

  constructor(body: ApiError) {
    super(body.message);
    this.name = 'ApiRequestError';
    this.statusCode = body.statusCode;
    this.code = body.code;
    this.errors = body.errors ?? [];
    this.requestId = body.meta?.requestId;
  }

  /** True when the caller needs to sign in (or refresh) before retrying. */
  get isAuthError(): boolean {
    return (
      this.statusCode === 401 ||
      this.code === ApiErrorCode.UNAUTHENTICATED ||
      this.code === ApiErrorCode.TOKEN_EXPIRED
    );
  }

  get isNotFound(): boolean {
    return this.statusCode === 404;
  }

  /** `{ title: "Title must be at least 8 characters" }` for react-hook-form. */
  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const item of this.errors) {
      if (item.field && !result[item.field]) result[item.field] = item.message;
    }
    return result;
  }
}

/** The network never even reached the API (offline, DNS, connection refused). */
export class NetworkError extends Error {
  constructor(cause?: unknown) {
    super('Could not reach the DevLink API. Is the server running?');
    this.name = 'NetworkError';
    this.cause = cause;
  }
}

export function isApiError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError;
}

/** A message safe to show a user, whatever went wrong. */
export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof ApiRequestError || error instanceof NetworkError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
