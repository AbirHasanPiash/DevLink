'use client';

import { buildUrl, performRequest, type Envelope, type RequestOptions } from './core';
import { ApiRequestError } from './errors';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

/**
 * Browser API client.
 *
 * Credentials are the httpOnly session cookies — no token is ever readable from
 * JavaScript. When the access cookie has expired the API answers 401 with
 * `code: TOKEN_EXPIRED`; we refresh once and replay the original request.
 *
 * The refresh is *single-flight*: twenty components rendering at once produce
 * one refresh call, not twenty. Without this, parallel refreshes would rotate
 * the token concurrently and trip the API's reuse detection.
 */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const response = await fetch(buildUrl(BASE_URL, '/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      // Release the latch on the next tick so concurrent callers all observe
      // the same result before a new attempt can start.
      queueMicrotask(() => {
        refreshInFlight = null;
      });
    }
  })();

  return refreshInFlight;
}

export async function apiFetch<T, M extends object = Record<string, never>>(
  path: string,
  options: RequestOptions = {},
): Promise<Envelope<T, M>> {
  const url = buildUrl(BASE_URL, path, options.query);
  const request = { ...options, credentials: 'include' as const };

  try {
    return await performRequest<T, M>(url, request);
  } catch (error) {
    const shouldRetry =
      error instanceof ApiRequestError && error.isAuthError && !path.startsWith('/auth/');

    if (!shouldRetry) throw error;
    if (!(await refreshSession())) throw error;

    return performRequest<T, M>(url, request);
  }
}

/** Convenience wrappers so call sites read as verbs. */
export const api = {
  get: <T, M extends object = Record<string, never>>(path: string, options?: RequestOptions) =>
    apiFetch<T, M>(path, { ...options, method: 'GET' }),
  post: <T, M extends object = Record<string, never>>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ) => apiFetch<T, M>(path, { ...options, method: 'POST', body }),
  patch: <T, M extends object = Record<string, never>>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ) => apiFetch<T, M>(path, { ...options, method: 'PATCH', body }),
  put: <T, M extends object = Record<string, never>>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ) => apiFetch<T, M>(path, { ...options, method: 'PUT', body }),
  delete: <T, M extends object = Record<string, never>>(path: string, options?: RequestOptions) =>
    apiFetch<T, M>(path, { ...options, method: 'DELETE' }),
};
