import 'server-only';

import { cookies } from 'next/headers';
import { buildUrl, performRequest, type Envelope, type RequestOptions } from './core';
import { ApiRequestError } from './errors';

/**
 * Server-side API client, used by React Server Components.
 *
 * `INTERNAL_API_URL` lets the Next server reach the API over a private network
 * (`http://api:4000` inside Docker) while the browser still uses the public
 * address. The caller's session cookies are forwarded, so a server-rendered
 * feed already knows which posts *you* have reacted to — no post-hydration
 * flicker while personalisation catches up.
 */
const BASE_URL =
  process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

async function sessionHeader(): Promise<Record<string, string>> {
  const store = await cookies();
  const all = store.getAll();
  if (all.length === 0) return {};
  return { cookie: all.map((c) => `${c.name}=${c.value}`).join('; ') };
}

export async function serverFetch<T, M extends object = Record<string, never>>(
  path: string,
  options: RequestOptions = {},
): Promise<Envelope<T, M>> {
  return performRequest<T, M>(buildUrl(BASE_URL, path, options.query), {
    ...options,
    headers: { ...(await sessionHeader()), ...options.headers },
    // Personalised responses must never land in a shared cache.
    cache: options.cache ?? 'no-store',
  });
}

/**
 * Same as {@link serverFetch}, but returns `null` for a 404 instead of throwing,
 * so a page can render `notFound()` without a try/catch.
 */
export async function serverFetchOrNull<T, M extends object = Record<string, never>>(
  path: string,
  options: RequestOptions = {},
): Promise<Envelope<T, M> | null> {
  try {
    return await serverFetch<T, M>(path, options);
  } catch (error) {
    if (error instanceof ApiRequestError && error.isNotFound) return null;
    throw error;
  }
}
