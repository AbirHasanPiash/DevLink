/**
 * Emits `docs/openapi.json` without starting a server.
 *
 * Committing the generated document means the API surface is reviewable in a
 * diff, and CI can fail a pull request that changes the contract without
 * meaning to. Run with `pnpm openapi`.
 */
import { NestFactory } from '@nestjs/core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { AppModule } from './app.module';
import { buildAppConfig } from './config/app-config';
import { buildOpenApiDocument } from './swagger';

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  const document = buildOpenApiDocument(app, buildAppConfig());
  const target = resolve(__dirname, '../../../docs/openapi.json');

  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

  const paths = Object.keys(document.paths ?? {}).length;
  const schemas = Object.keys(document.components?.schemas ?? {}).length;
  process.stdout.write(`Wrote ${target}\n  ${paths} paths · ${schemas} schemas\n`);

  await app.close();
}

main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
