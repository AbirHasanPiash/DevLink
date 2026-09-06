import { z } from 'zod';

/**
 * Every environment variable the API reads, in one schema.
 *
 * The process parses this at boot and refuses to start on a bad value, so a
 * typo in `.env` fails immediately with a readable message instead of surfacing
 * as a mysterious 500 an hour later.
 */

const DurationSchema = z
  .string()
  .regex(/^\d+(ms|s|m|h|d|w|y)$/, 'Use a duration like "15m", "7d" or "900s"');

const BooleanSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

const csvWithDefault = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    );

const SecretSchema = z
  .string()
  .min(32, 'Secrets must be at least 32 characters — generate one with `openssl rand -base64 48`');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    API_PREFIX: z
      .string()
      .default('api/v1')
      .transform((value) => value.replace(/^\/+|\/+$/g, '')),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    DATABASE_URL: z
      .string()
      .min(1)
      .refine(
        (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
        'DATABASE_URL must be a PostgreSQL connection string',
      ),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

    JWT_ACCESS_SECRET: SecretSchema,
    JWT_REFRESH_SECRET: SecretSchema,
    JWT_ACCESS_TTL: DurationSchema.default('15m'),
    JWT_REFRESH_TTL: DurationSchema.default('30d'),
    REFRESH_REUSE_GRACE_MS: z.coerce.number().int().min(0).max(120_000).default(20_000),

    COOKIE_DOMAIN: z.string().default('localhost'),
    COOKIE_SECURE: BooleanSchema.default(false),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    CORS_ORIGINS: csvWithDefault('http://localhost:3000'),

    THROTTLE_TTL_MS: z.coerce.number().int().min(1000).default(60_000),
    THROTTLE_LIMIT: z.coerce.number().int().min(1).default(300),
    AUTH_THROTTLE_TTL_MS: z.coerce.number().int().min(1000).default(300_000),
    AUTH_THROTTLE_LIMIT: z.coerce.number().int().min(1).default(20),

    SWAGGER_ENABLED: BooleanSchema.default(true),
  })
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    message: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different',
    path: ['JWT_REFRESH_SECRET'],
  })
  .refine((env) => !(env.COOKIE_SAME_SITE === 'none' && !env.COOKIE_SECURE), {
    message: 'COOKIE_SAME_SITE=none requires COOKIE_SECURE=true',
    path: ['COOKIE_SECURE'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.JWT_ACCESS_SECRET.includes('dev-only'), {
    message: 'Refusing to start in production with the development JWT secrets',
    path: ['JWT_ACCESS_SECRET'],
  });

export type Env = z.infer<typeof envSchema>;

/** Parses `process.env`, throwing a single readable error listing every problem. */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const details = result.error.issues
    .map((issue) => `  • ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${details}\n`);
}
