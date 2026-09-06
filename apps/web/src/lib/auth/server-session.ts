import 'server-only';

import type { AuthUser } from '@devlink/contracts';
import { cache } from 'react';
import { ApiRequestError } from '../api/errors';
import { serverFetch } from '../api/server';

/**
 * Resolves the session during a server render.
 *
 * Wrapped in React's `cache()`, so a request that needs the session in several
 * places — the root layout *and* a page that guards on it — costs one call to
 * the API rather than one per caller.
 *
 * Being signed out is a normal state for most pages, so a 401 returns `null`
 * rather than throwing. Any *other* failure (the API is down, rate-limited,
 * mid-deploy) also renders as anonymous — that is the safe fallback — but it is
 * logged, because silently degrading a signed-in user to a guest is exactly the
 * kind of bug that otherwise goes unnoticed.
 */
export const getServerSession = cache(async (): Promise<AuthUser | null> => {
  try {
    const { data } = await serverFetch<AuthUser>('/auth/me');
    return data;
  } catch (error) {
    if (error instanceof ApiRequestError && error.isAuthError) return null;

    console.warn(
      '[DevLink] could not resolve the session; rendering as a guest.',
      error instanceof Error ? error.message : error,
    );
    return null;
  }
});
