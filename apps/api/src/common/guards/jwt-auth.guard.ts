import { type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ApiErrorCode } from '@devlink/contracts';
import type { Observable } from 'rxjs';
import { OPTIONAL_AUTH_KEY, PUBLIC_ROUTE_KEY } from '../decorators/auth.decorators';
import { ApiException } from '../exceptions/api.exception';

/**
 * Registered globally, so routes are protected unless they opt out. Forgetting a
 * guard on a new mutating endpoint is therefore impossible — the failure mode is
 * "too locked down", not "accidentally public".
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    return super.canActivate(context);
  }

  override handleRequest<TUser>(
    err: unknown,
    user: TUser | false,
    info: unknown,
    context: ExecutionContext,
  ): TUser {
    const isOptional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (user) return user;
    // `undefined` (not a throw) leaves the route anonymous but still reachable.
    if (isOptional) return undefined as TUser;

    // Distinguish "expired" from "missing/invalid": the browser client uses this
    // code to decide whether to silently refresh or send the user to sign in.
    const name = (info as Error | undefined)?.name;
    if (name === 'TokenExpiredError') {
      throw ApiException.unauthenticated('Access token has expired', ApiErrorCode.TOKEN_EXPIRED);
    }
    if (err instanceof Error) {
      throw ApiException.unauthenticated(err.message);
    }
    throw ApiException.unauthenticated();
  }
}
