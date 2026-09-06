import path from 'node:path';

/**
 * The e2e suite must never touch the development database.
 *
 * Both the global setup (which creates and migrates the schema) and the test
 * workers (which boot the Nest app) derive the same URL from the same rule, so
 * there is no way for them to disagree about which database is under test.
 */
export function loadApiEnv(): void {
  for (const file of ['.env', '.env.local']) {
    try {
      process.loadEnvFile(path.join(__dirname, '..', file));
    } catch {
      // In CI the variables come from the environment.
    }
  }
}

export function resolveTestDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;

  const base = process.env.DATABASE_URL;
  if (!base) {
    throw new Error(
      'Neither TEST_DATABASE_URL nor DATABASE_URL is set — copy apps/api/.env.example to apps/api/.env',
    );
  }

  const url = new URL(base);
  const name = url.pathname.replace(/^\//, '') || 'devlink';
  if (name.endsWith('_test')) return url.toString();

  url.pathname = `/${name}_test`;
  return url.toString();
}

/** The `postgres` maintenance database on the same server, for CREATE DATABASE. */
export function maintenanceUrl(testUrl: string): { url: string; database: string } {
  const url = new URL(testUrl);
  const database = url.pathname.replace(/^\//, '');
  url.pathname = '/postgres';
  return { url: url.toString(), database };
}
