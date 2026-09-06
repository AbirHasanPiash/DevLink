import { NextResponse, type NextRequest } from 'next/server';

const ACCESS_COOKIE = 'devlink_at';
const REFRESH_COOKIE = 'devlink_rt';

/** Refresh this many seconds before the access token actually expires. */
const REFRESH_SKEW_SECONDS = 30;

const API_URL =
  process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

/**
 * Keeps the server-rendered session alive.
 *
 * (Next 16 calls this convention `proxy`; it is the old `middleware` file.)
 *
 * A React Server Component cannot set cookies, so if the short-lived access
 * token expires between page loads the RSC would render the page as if the user
 * were signed out. Middleware runs *before* rendering and can set cookies, so
 * this is the right place to notice an expiring token, exchange the refresh
 * cookie for a new pair, and hand both the request and the response the new
 * values.
 *
 * It only calls the API when the access token is actually missing or about to
 * expire, so the overwhelming majority of navigations pay nothing.
 */
function expiresWithinSkew(token: string): boolean {
  const payload = token.split('.')[1];
  if (!payload) return true;

  try {
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      exp?: number;
    };

    if (typeof decoded.exp !== 'number') return true;
    return decoded.exp - REFRESH_SKEW_SECONDS <= Math.floor(Date.now() / 1000);
  } catch {
    // Unreadable token: treat it as expired and let the API be the judge.
    return true;
  }
}

export default async function proxy(request: NextRequest) {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;

  // Nothing to renew, or nothing to renew it with.
  if (!refresh || (access && !expiresWithinSkew(access))) {
    return NextResponse.next();
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL.replace(/\/$/, '')}/auth/refresh`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        cookie: `${REFRESH_COOKIE}=${refresh}`,
      },
    });
  } catch {
    // The API is unreachable; render as a guest rather than failing the page.
    return NextResponse.next();
  }

  if (!upstream.ok) {
    // The session is genuinely over — clear the cookies so we stop retrying on
    // every navigation.
    const response = NextResponse.next();
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
    return response;
  }

  const setCookie = upstream.headers.getSetCookie();
  const renewedAccess = readCookie(setCookie, ACCESS_COOKIE);
  const renewedRefresh = readCookie(setCookie, REFRESH_COOKIE);

  // Rewrite the *request* cookies too, so the RSC render that follows in this
  // same pass already sees the fresh session.
  const headers = new Headers(request.headers);
  if (renewedAccess) {
    request.cookies.set(ACCESS_COOKIE, renewedAccess);
    headers.set('cookie', request.cookies.toString());
  }

  const response = NextResponse.next({ request: { headers } });
  for (const cookie of setCookie) response.headers.append('set-cookie', cookie);
  if (renewedRefresh) request.cookies.set(REFRESH_COOKIE, renewedRefresh);

  return response;
}

function readCookie(setCookieHeaders: string[], name: string): string | undefined {
  const match = setCookieHeaders.find((header) => header.startsWith(`${name}=`));
  return match?.split(';')[0]?.slice(name.length + 1);
}

export const config = {
  // Skip static assets and the Next internals — they never need a session.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|.*\\.(?:png|svg|jpg)).*)',
  ],
};
