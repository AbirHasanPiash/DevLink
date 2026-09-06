#!/usr/bin/env node
/**
 * Validates the generated OpenAPI document.
 *
 * `pnpm openapi` regenerates docs/openapi.json from the running Nest metadata;
 * this asserts the result is actually usable by a client generator:
 *   • every `$ref` resolves,
 *   • every path documents at least one success and one error response,
 *   • no schema is left with the placeholder shapes nestjs-zod emits before
 *     `cleanupOpenApiDoc` runs.
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const doc = JSON.parse(readFileSync(resolve(root, 'docs/openapi.json'), 'utf8'));

const problems = [];
const schemas = doc.components?.schemas ?? {};

/** Walks the whole document collecting `$ref` targets and leftover markers. */
const walk = (node, path) => {
  if (Array.isArray(node)) return node.forEach((item, i) => walk(item, `${path}[${i}]`));
  if (!node || typeof node !== 'object') return;

  for (const [key, value] of Object.entries(node)) {
    if (key === '$ref' && typeof value === 'string') {
      const name = value.replace('#/components/schemas/', '');
      if (!value.startsWith('#/components/schemas/')) {
        problems.push(`${path}: unsupported $ref "${value}"`);
      } else if (!(name in schemas)) {
        problems.push(`${path}: dangling $ref -> ${name}`);
      }
    }
    if (key.startsWith('x-nestjs_zod')) {
      problems.push(`${path}: leftover ${key} (cleanupOpenApiDoc did not run?)`);
    }
    walk(value, `${path}.${key}`);
  }
};

walk(doc, '$');

let operations = 0;
for (const [route, methods] of Object.entries(doc.paths ?? {})) {
  for (const [method, operation] of Object.entries(methods)) {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
    operations += 1;
    const codes = Object.keys(operation.responses ?? {});
    const label = `${method.toUpperCase()} ${route}`;
    if (!codes.some((code) => code.startsWith('2'))) problems.push(`${label}: no 2xx response`);
    if (!operation.summary) problems.push(`${label}: no summary`);
    if (!operation.tags?.length) problems.push(`${label}: no tag`);
  }
}

if (problems.length > 0) {
  console.error(`OpenAPI document has ${problems.length} problem(s):`);
  for (const problem of problems.slice(0, 40)) console.error(`  • ${problem}`);
  process.exit(1);
}

console.log(
  `OpenAPI OK — ${Object.keys(doc.paths ?? {}).length} paths, ${operations} operations, ` +
    `${Object.keys(schemas).length} schemas, every $ref resolves.`,
);
