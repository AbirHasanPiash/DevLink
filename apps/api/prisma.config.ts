import path from 'node:path';
import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 moved the datasource URL out of `schema.prisma` and stopped
 * auto-loading `.env`, so we load it here explicitly (Node's built-in loader,
 * no dotenv dependency) and hand the URL to the CLI.
 *
 * At runtime the application does not use this file at all — it builds a
 * `PrismaPg` driver adapter from the same variable (see src/prisma/prisma.service.ts).
 */
for (const file of ['.env', '.env.local']) {
  try {
    process.loadEnvFile(path.join(__dirname, file));
  } catch {
    // Optional: in CI and Docker the variables come from the environment.
  }
}

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations'),
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL,
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
