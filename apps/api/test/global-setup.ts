import { execFileSync } from 'node:child_process';
import { Client } from 'pg';
import { loadApiEnv, maintenanceUrl, resolveTestDatabaseUrl } from './database';

/**
 * Creates the e2e database if it does not exist and brings it up to the current
 * migration, so `pnpm test:e2e` works from a clean checkout with nothing but
 * `docker compose up -d db` beforehand.
 */
export default async function globalSetup(): Promise<void> {
  loadApiEnv();

  const testUrl = resolveTestDatabaseUrl();
  const { url, database } = maintenanceUrl(testUrl);

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (existing.rowCount === 0) {
      // Identifiers cannot be parameterised; the name comes from our own URL.
      await client.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
      process.stdout.write(`\n  created test database "${database}"\n`);
    }
  } finally {
    await client.end();
  }

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: `${__dirname}/..`,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'pipe',
  });

  process.env.DATABASE_URL = testUrl;
}
