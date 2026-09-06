import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

/**
 * Loads `apps/api/.env` the same way `prisma.config.ts` does, so scripts run
 * with `tsx` see the same configuration as the CLI and the server.
 * Node's built-in loader means no dotenv dependency.
 */
export function loadScriptEnv(): void {
  for (const file of ['.env', '.env.local']) {
    try {
      process.loadEnvFile(path.join(__dirname, '..', file));
    } catch {
      // Optional: in CI and Docker the variables come from the environment.
    }
  }
}

/** A standalone Prisma client for scripts that run outside the Nest container. */
export function createScriptClient(): PrismaClient {
  loadScriptEnv();

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set — copy apps/api/.env.example to apps/api/.env');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
