import type { ApiError, ApiSuccess, CursorPageMeta, OffsetPageMeta } from '@devlink/contracts';
import { ApiRequestError, NetworkError } from './errors';

export type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Forwarded to Next's extended fetch for RSC caching. */
  next?: { revalidate?: number | false; tags?: string[] };
  cache?: RequestCache;
  credentials?: RequestCredentials;
}

export interface Envelope<T, M extends object = Record<string, never>> {
  data: T;
  message?: string;
  meta: ApiSuccess<T, M>['meta'];
}

export type CursorEnvelope<T> = Envelope<T[], { pagination: CursorPageMeta }>;
export type OffsetEnvelope<T> = Envelope<T[], { pagination: OffsetPageMeta }>;

export function buildUrl(base: string, path: string, query?: Query): string {
  const url = new URL(`${base.replace(/\/$/, '')}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/**
 * The one place an HTTP response is turned into either data or a typed error.
 *
 * Both the browser client and the server-side (RSC) client funnel through here,
 * so the envelope is unwrapped identically on both sides and no caller ever
 * touches `response.ok` or `body.success`.
 */
export async function performRequest<T, M extends object = Record<string, never>>(
  url: string,
  options: RequestOptions,
): Promise<Envelope<T, M>> {
  const hasBody = options.body !== undefined;

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      credentials: options.credentials,
      cache: options.cache,
      ...(options.next ? { next: options.next } : {}),
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new NetworkError(cause);
  }

  // 204 and other empty bodies are legitimate; treat them as `null` data.
  const text = await response.text();
  const payload: unknown = text ? safeParse(text) : null;

  if (!response.ok) {
    throw new ApiRequestError(normaliseError(payload, response, url));
  }

  if (payload && typeof payload === 'object' && 'success' in payload) {
    const envelope = payload as ApiSuccess<T, M>;
    return { data: envelope.data, message: envelope.message, meta: envelope.meta };
  }

  // Endpoints outside the global prefix (e.g. /health) are not enveloped.
  return { data: payload as T, meta: {} as ApiSuccess<T, M>['meta'] };
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function normaliseError(payload: unknown, response: Response, url: string): ApiError {
  if (
    payload &&
    typeof payload === 'object' &&
    'success' in payload &&
    !(payload as ApiError).success
  ) {
    return payload as ApiError;
  }

  // A proxy, a gateway or a crash returned something that is not our envelope.
  return {
    success: false,
    statusCode: response.status,
    code: response.status >= 500 ? 'INTERNAL' : 'VALIDATION_FAILED',
    message:
      response.status >= 500
        ? 'The DevLink API is not responding correctly right now.'
        : `Request failed with status ${response.status}`,
    errors: [],
    meta: {
      requestId: response.headers.get('x-request-id') ?? 'unknown',
      timestamp: new Date().toISOString(),
      path: new URL(url).pathname,
    },
  };
}
