import { loadApiEnv, resolveTestDatabaseUrl } from './database';

// Runs inside every worker, before the Nest app reads its configuration.
loadApiEnv();
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = resolveTestDatabaseUrl();
process.env.LOG_LEVEL = 'silent';
// Rate limits would otherwise trip while the suite hammers the auth endpoints.
process.env.THROTTLE_LIMIT = '10000';
process.env.AUTH_THROTTLE_LIMIT = '10000';
