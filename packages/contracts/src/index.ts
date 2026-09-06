/**
 * `@devlink/contracts` — the API contract shared by the NestJS server and the
 * Next.js client.
 *
 * Each schema is written once here and then:
 *   • becomes a validated Nest DTO via `createZodDto()` (see apps/api/src/**\/dto),
 *   • is rendered into the OpenAPI document served at `/api/docs`,
 *   • types the browser API client and react-hook-form resolvers in apps/web.
 *
 * Because both sides import the same object, a contract change that breaks the
 * client fails at compile time instead of at runtime.
 */
export * from './common/envelope';
export * from './common/pagination';
export * from './common/primitives';
export * from './ranking';
export * from './auth';
export * from './developers';
export * from './posts';
export * from './comments';
export * from './reactions';
export * from './tags';
