import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../exceptions/api.exception';

export const PUBLIC_ROUTE_KEY = 'devlink:public-route';
export const OPTIONAL_AUTH_KEY = 'devlink:optional-auth';

/** No authentication is attempted at all (login, register, health, …). */
export const Public = () => SetMetadata(PUBLIC_ROUTE_KEY, true);

/**
 * The route works for anonymous callers, but personalises its response when a
 * valid token is present (e.g. `viewerReaction` on a feed).
 */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);

/** The identity carried by a verified access token. */
export interface AuthenticatedUser {
  readonly id: string;
  readonly username: string;
  readonly email: string;
  /** Token family id — identifies the login session the token came from. */
  readonly sessionId: string;
}

/** Injects the authenticated user; throws if the route is not actually guarded. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const user = context.switchToHttp().getRequest<Request>().user;
    if (!user) throw ApiException.unauthenticated();
    return user;
  },
);

/** Injects the authenticated user, or `undefined` on an `@OptionalAuth()` route. */
export const MaybeUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser | undefined =>
    context.switchToHttp().getRequest<Request>().user,
);
