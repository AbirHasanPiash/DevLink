import { type Env, parseEnv } from './env.schema';

/**
 * The validated, structured configuration injected across the app.
 *
 * Providers depend on this object rather than on `ConfigService.get('a.b.c')`
 * strings, so every configuration read is checked by the compiler.
 */
export interface AppConfig {
  readonly env: Env['NODE_ENV'];
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
  readonly apiPrefix: string;
  readonly logLevel: Env['LOG_LEVEL'];
  readonly swaggerEnabled: boolean;
  readonly database: {
    readonly url: string;
    readonly poolMax: number;
  };
  readonly auth: {
    readonly accessSecret: string;
    readonly refreshSecret: string;
    readonly accessTtl: string;
    readonly refreshTtl: string;
    readonly accessTtlSeconds: number;
    readonly refreshTtlSeconds: number;
    readonly refreshReuseGraceMs: number;
  };
  readonly cookies: {
    readonly domain: string;
    readonly secure: boolean;
    readonly sameSite: 'lax' | 'strict' | 'none';
  };
  readonly cors: {
    readonly origins: string[];
  };
  readonly throttle: {
    readonly ttlMs: number;
    readonly limit: number;
    readonly authTtlMs: number;
    readonly authLimit: number;
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');

const DURATION_UNITS: Record<string, number> = {
  ms: 1 / 1000,
  s: 1,
  m: 60,
  h: 3_600,
  d: 86_400,
  w: 604_800,
  y: 31_536_000,
};

/** `"15m"` → `900`. Mirrors the subset of `ms`/jsonwebtoken syntax we allow. */
export function durationToSeconds(duration: string): number {
  const match = /^(\d+)(ms|s|m|h|d|w|y)$/.exec(duration);
  if (!match) throw new Error(`Unsupported duration: ${duration}`);
  const [, amount, unit] = match;
  return Math.round(Number(amount) * (DURATION_UNITS[unit as string] as number));
}

export function buildAppConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const env = parseEnv(source);

  return Object.freeze({
    env: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    isTest: env.NODE_ENV === 'test',
    port: env.PORT,
    apiPrefix: env.API_PREFIX,
    logLevel: env.LOG_LEVEL,
    swaggerEnabled: env.SWAGGER_ENABLED,
    database: Object.freeze({
      url: env.DATABASE_URL,
      poolMax: env.DATABASE_POOL_MAX,
    }),
    auth: Object.freeze({
      accessSecret: env.JWT_ACCESS_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      accessTtl: env.JWT_ACCESS_TTL,
      refreshTtl: env.JWT_REFRESH_TTL,
      accessTtlSeconds: durationToSeconds(env.JWT_ACCESS_TTL),
      refreshTtlSeconds: durationToSeconds(env.JWT_REFRESH_TTL),
      refreshReuseGraceMs: env.REFRESH_REUSE_GRACE_MS,
    }),
    cookies: Object.freeze({
      domain: env.COOKIE_DOMAIN,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
    }),
    cors: Object.freeze({ origins: env.CORS_ORIGINS }),
    throttle: Object.freeze({
      ttlMs: env.THROTTLE_TTL_MS,
      limit: env.THROTTLE_LIMIT,
      authTtlMs: env.AUTH_THROTTLE_TTL_MS,
      authLimit: env.AUTH_THROTTLE_LIMIT,
    }),
  });
}
