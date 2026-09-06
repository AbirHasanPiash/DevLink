import { Inject, Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { AccessTokenPayloadSchema, type AccessTokenPayload } from '@devlink/contracts';
import type { Request } from 'express';
import { ExtractJwt, Strategy, type StrategyOptionsWithoutRequest } from 'passport-jwt';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { ACCESS_TOKEN_COOKIE } from '../../common/constants';
import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';

/**
 * Access tokens arrive one of two ways:
 *
 *  • `Authorization: Bearer <jwt>` — API clients, Swagger "Try it out", tests.
 *  • the `devlink_at` httpOnly cookie — the browser client, which never puts a
 *    token in JavaScript-readable storage.
 *
 * Both paths end up here. The payload is trusted without a database round-trip
 * (that is the point of a short-lived signed token); anything needing live user
 * data loads it explicitly.
 */
const cookieExtractor = (req: Request): string | null => {
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  return cookies?.[ACCESS_TOKEN_COOKIE] ?? null;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        cookieExtractor,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.auth.accessSecret,
      issuer: 'devlink',
      audience: 'devlink-api',
    } satisfies StrategyOptionsWithoutRequest);
  }

  validate(payload: unknown): AuthenticatedUser {
    const claims: AccessTokenPayload = AccessTokenPayloadSchema.parse(payload);
    return {
      id: claims.sub,
      username: claims.username,
      email: claims.email,
      sessionId: claims.sid,
    };
  }
}
