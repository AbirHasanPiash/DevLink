import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../common/constants';
import { APP_CONFIG, type AppConfig } from '../config/app-config';

/**
 * Browser sessions live in httpOnly cookies rather than `localStorage`.
 *
 * Nothing in the page can read a token, so an XSS bug cannot exfiltrate one.
 * `SameSite=Lax` means the cookies are not attached to cross-site POSTs, which
 * — together with a JSON-only API that rejects form content types — covers CSRF
 * without a separate token.
 *
 * The refresh cookie is additionally path-scoped to the auth routes, so it is
 * never sent on ordinary API calls.
 */
@Injectable()
export class CookiesService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  private base(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.cookies.secure,
      sameSite: this.config.cookies.sameSite,
      // An explicit `localhost` Domain attribute is rejected by some browsers;
      // omitting it yields a host-only cookie, which is what we want locally.
      ...(this.config.cookies.domain && this.config.cookies.domain !== 'localhost'
        ? { domain: this.config.cookies.domain }
        : {}),
      path: '/',
    };
  }

  private refreshPath(): string {
    return `/${this.config.apiPrefix}/auth`;
  }

  setSession(response: Response, tokens: { accessToken: string; refreshToken: string }): void {
    response.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
      ...this.base(),
      maxAge: this.config.auth.accessTtlSeconds * 1000,
    });
    response.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
      ...this.base(),
      path: this.refreshPath(),
      maxAge: this.config.auth.refreshTtlSeconds * 1000,
    });
  }

  clearSession(response: Response): void {
    response.clearCookie(ACCESS_TOKEN_COOKIE, this.base());
    response.clearCookie(REFRESH_TOKEN_COOKIE, { ...this.base(), path: this.refreshPath() });
  }
}
