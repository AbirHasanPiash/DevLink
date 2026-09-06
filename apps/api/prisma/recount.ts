/**
 * `pnpm db:recount` — rebuilds every denormalised counter from source rows.
 * Safe to run at any time; useful after a restore or a manual data fix.
 */
import { recountAll } from '../src/counters/recount';
import { createScriptClient } from './client';

async function main(): Promise<void> {
  const prisma = createScriptClient();
  const started = Date.now();
  try {
    await recountAll(prisma);
    process.stdout.write(`Counters rebuilt in ${Date.now() - started}ms\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
