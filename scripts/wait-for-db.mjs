#!/usr/bin/env node
/** Blocks until PostgreSQL accepts TCP connections, so `pnpm db:up` is sequential. */
import net from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(root, 'apps/api/.env');
const url = existsSync(envPath)
  ? (/^DATABASE_URL=(.*)$/m.exec(readFileSync(envPath, 'utf8'))?.[1] ?? '')
  : '';
const port = Number(/:(\d+)\//.exec(url)?.[1] ?? 5433);

const probe = () =>
  new Promise((resolvePromise) => {
    const socket = new net.Socket();
    const done = (ok) => {
      socket.destroy();
      resolvePromise(ok);
    };
    socket.setTimeout(1000);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, '127.0.0.1');
  });

for (let attempt = 0; attempt < 60; attempt += 1) {
  if (await probe()) {
    process.stdout.write(`PostgreSQL is ready on port ${port}\n`);
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 500));
}

process.stderr.write(`PostgreSQL did not become ready on port ${port}\n`);
process.exit(1);
