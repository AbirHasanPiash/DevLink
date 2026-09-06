import { buildAppConfig, durationToSeconds } from './app-config';
import { parseEnv } from './env.schema';

const valid = {
  DATABASE_URL: 'postgresql://devlink:devlink@localhost:5433/devlink?schema=public',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
};

describe('parseEnv', () => {
  it('applies sensible defaults for everything optional', () => {
    const env = parseEnv(valid);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.API_PREFIX).toBe('api/v1');
    expect(env.JWT_ACCESS_TTL).toBe('15m');
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000']);
  });

  it('coerces numeric and boolean strings from the environment', () => {
    const env = parseEnv({ ...valid, PORT: '8080', SWAGGER_ENABLED: 'false' });
    expect(env.PORT).toBe(8080);
    expect(env.SWAGGER_ENABLED).toBe(false);
  });

  it('splits a comma-separated CORS list and trims each entry', () => {
    const env = parseEnv({ ...valid, CORS_ORIGINS: 'http://a.dev , https://b.dev' });
    expect(env.CORS_ORIGINS).toEqual(['http://a.dev', 'https://b.dev']);
  });

  it('strips stray slashes from the API prefix', () => {
    expect(parseEnv({ ...valid, API_PREFIX: '/api/v1/' }).API_PREFIX).toBe('api/v1');
  });

  it('reports every problem at once, not just the first', () => {
    const error = (() => {
      try {
        parseEnv({ DATABASE_URL: 'mysql://x', JWT_ACCESS_SECRET: 'short' });
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    })();

    expect(error).toContain('DATABASE_URL');
    expect(error).toContain('JWT_ACCESS_SECRET');
    expect(error).toContain('JWT_REFRESH_SECRET');
  });

  it('rejects a non-PostgreSQL database URL', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mongodb://localhost' })).toThrow(
      /PostgreSQL connection string/,
    );
  });

  it('rejects short secrets', () => {
    expect(() => parseEnv({ ...valid, JWT_ACCESS_SECRET: 'too-short' })).toThrow(
      /at least 32 characters/,
    );
  });

  it('rejects reusing one secret for both token types', () => {
    expect(() => parseEnv({ ...valid, JWT_REFRESH_SECRET: valid.JWT_ACCESS_SECRET })).toThrow(
      /must be different/,
    );
  });

  it('rejects SameSite=None without Secure — the browser would drop the cookie', () => {
    expect(() => parseEnv({ ...valid, COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'false' })).toThrow(
      /requires COOKIE_SECURE/,
    );
  });

  it('refuses to boot production with the development secrets', () => {
    expect(() =>
      parseEnv({
        ...valid,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'dev-only-access-secret-change-me-please-32',
      }),
    ).toThrow(/development JWT secrets/);
  });

  it('rejects a malformed duration', () => {
    expect(() => parseEnv({ ...valid, JWT_ACCESS_TTL: '15 minutes' })).toThrow(/duration/);
  });
});

describe('durationToSeconds', () => {
  it.each([
    ['500ms', 1],
    ['30s', 30],
    ['15m', 900],
    ['2h', 7200],
    ['30d', 2_592_000],
  ])('%s -> %d seconds', (input, expected) => {
    expect(durationToSeconds(input)).toBe(expected);
  });

  it('throws on an unsupported unit', () => {
    expect(() => durationToSeconds('3 fortnights')).toThrow(/Unsupported duration/);
  });
});

describe('buildAppConfig', () => {
  it('derives token lifetimes in seconds', () => {
    const config = buildAppConfig({ ...valid, JWT_ACCESS_TTL: '10m', JWT_REFRESH_TTL: '7d' });
    expect(config.auth.accessTtlSeconds).toBe(600);
    expect(config.auth.refreshTtlSeconds).toBe(604_800);
  });

  it('is frozen, so nothing can mutate configuration at runtime', () => {
    const config = buildAppConfig(valid);
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.auth)).toBe(true);
  });
});
