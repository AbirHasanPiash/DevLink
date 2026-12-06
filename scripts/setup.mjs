#!/usr/bin/env node
/**
 * `pnpm run setup` — one command from a fresh clone to a running, seeded DevLink.
 * Keep the `run`: plain `pnpm setup` is pnpm's own built-in and never reaches this script.
 *
 * Everything here is idempotent: existing .env files are never overwritten,
 * migrations are only applied if they are pending, and the seed truncates
 * before it writes. Run it as often as you like.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ESC = '[';
const c = {
  reset: `${ESC}0m`,
  dim: `${ESC}2m`,
  bold: `${ESC}1m`,
  green: `${ESC}32m`,
  yellow: `${ESC}33m`,
  red: `${ESC}31m`,
  cyan: `${ESC}36m`,
};

const log = {
  step: (message) => console.log(`\n${c.cyan}${c.bold}>${c.reset} ${c.bold}${message}${c.reset}`),
  ok: (message) => console.log(`  ${c.green}OK${c.reset}  ${message}`),
  info: (message) => console.log(`  ${c.dim}    ${message}${c.reset}`),
  warn: (message) => console.log(`  ${c.yellow}!!${c.reset}  ${message}`),
  fail: (message) => console.error(`  ${c.red}XX${c.reset}  ${message}`),
};

const run = (command, args, options = {}) =>
  spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: false, ...options });

const capture = (command, args, options = {}) => {
  try {
    return execFileSync(command, args, { cwd: root, encoding: 'utf8', ...options }).trim();
  } catch {
    return null;
  }
};

const secret = () => randomBytes(36).toString('base64url');

/** Copies `.env.example` to the target and swaps in real secrets on first creation. */
function ensureEnv(example, target, replacements = {}) {
  const examplePath = join(root, example);
  const targetPath = join(root, target);

  if (existsSync(targetPath)) {
    log.info(`${target} already exists — left untouched`);
    return;
  }

  copyFileSync(examplePath, targetPath);
  let contents = readFileSync(targetPath, 'utf8');
  for (const [key, value] of Object.entries(replacements)) {
    contents = contents.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`);
  }
  writeFileSync(targetPath, contents);
  log.ok(`created ${target}`);
}

function portOpen(port, host = '127.0.0.1', timeout = 1000) {
  return new Promise((resolveOpen) => {
    const socket = new net.Socket();
    const done = (result) => {
      socket.destroy();
      resolveOpen(result);
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

async function waitForDatabase(port, attempts = 40) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (await portOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function readEnvValue(file, key) {
  const path = join(root, file);
  if (!existsSync(path)) return null;
  const match = new RegExp(`^${key}=(.*)$`, 'm').exec(readFileSync(path, 'utf8'));
  return match?.[1]?.trim() ?? null;
}

async function main() {
  console.log(`\n${c.bold}DevLink setup${c.reset}\n${c.dim}${'-'.repeat(46)}${c.reset}`);

  // 1. Environment files.
  log.step('Environment');
  ensureEnv('.env.example', '.env');
  ensureEnv('apps/api/.env.example', 'apps/api/.env', {
    JWT_ACCESS_SECRET: secret(),
    JWT_REFRESH_SECRET: secret(),
  });
  ensureEnv('apps/web/.env.example', 'apps/web/.env.local');

  // 2. Database container.
  log.step('PostgreSQL');
  const dbUrl = readEnvValue('apps/api/.env', 'DATABASE_URL') ?? '';
  const port = Number(/:(\d+)\//.exec(dbUrl)?.[1] ?? 5433);

  if (await portOpen(port)) {
    log.ok(`something is already listening on port ${port}`);
  } else if (capture('docker', ['--version'])) {
    log.info('starting the devlink-postgres container...');
    const started = run('docker', ['compose', 'up', '-d', 'db']);
    if (started.status !== 0) {
      log.fail('docker compose failed — start PostgreSQL yourself, then re-run `pnpm run setup`');
      process.exit(1);
    }
    if (!(await waitForDatabase(port))) {
      log.fail(`PostgreSQL did not accept connections on port ${port} in time`);
      process.exit(1);
    }
    log.ok(`PostgreSQL is accepting connections on port ${port}`);
  } else {
    log.fail('Docker is not available and nothing is listening on the database port.');
    log.info('Point DATABASE_URL in apps/api/.env at a PostgreSQL 14+ server and re-run.');
    process.exit(1);
  }

  // 3. Schema and data.
  log.step('Schema');
  if (
    run('pnpm', ['--filter', '@devlink/api', 'exec', 'prisma', 'migrate', 'deploy']).status !== 0
  ) {
    log.fail('prisma migrate deploy failed');
    process.exit(1);
  }
  run('pnpm', ['--filter', '@devlink/api', 'exec', 'prisma', 'generate']);
  log.ok('database is up to date');

  log.step('Seed data');
  if (run('pnpm', ['--filter', '@devlink/api', 'db:seed']).status !== 0) {
    log.fail('seeding failed');
    process.exit(1);
  }

  // 4. Done.
  console.log(`\n${c.green}${c.bold}DevLink is ready.${c.reset}\n`);
  console.log(
    `  ${c.bold}pnpm dev${c.reset}   ${c.dim}start the API and the web app together${c.reset}`,
  );
  console.log(`  ${c.dim}web ${c.reset}      http://localhost:3000`);
  console.log(`  ${c.dim}api ${c.reset}      http://localhost:4000/api/v1`);
  console.log(`  ${c.dim}docs${c.reset}      http://localhost:4000/api/docs`);
  console.log(
    `\n  ${c.dim}Sign in with${c.reset} ada@devlink.dev ${c.dim}/${c.reset} Passw0rd!Dev\n`,
  );
}

main().catch((error) => {
  log.fail(String(error));
  process.exit(1);
});
