import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from './common/constants';
import type { AppConfig } from './config/app-config';

const DESCRIPTION = `
A developer community API: posts, threaded comments, reactions, ranking and
developer profiles.

### Response envelope

Every response — success or failure — uses one of two shapes, produced centrally
by an interceptor and an exception filter:

\`\`\`jsonc
// success
{ "success": true, "data": { }, "message": "optional",
  "meta": { "requestId": "01JM…", "timestamp": "2026-02-11T09:30:00.000Z" } }

// failure
{ "success": false, "statusCode": 400, "code": "VALIDATION_FAILED",
  "message": "Title must be at least 8 characters",
  "errors": [{ "field": "title", "code": "too_small", "message": "…" }],
  "meta": { "requestId": "01JM…", "timestamp": "…", "path": "/api/v1/posts" } }
\`\`\`

Clients should branch on the stable \`code\`, not on the message text. List
endpoints add \`meta.pagination\`.

### Authentication

\`POST /auth/login\` returns an access token **and** sets two httpOnly cookies.

* **Browsers** rely on the cookies — no token ever touches JavaScript.
* **Scripted clients** (including "Authorize" below) send
  \`Authorization: Bearer <accessToken>\`.

Access tokens are short-lived; \`POST /auth/refresh\` rotates the pair. Each
refresh token works exactly once, and replaying a spent one revokes the whole
session family.

### Ranking

\`score = (likes − dislikes) + commentCount × 2\`, and the default *Hot* feed
orders by \`sign(score) × log₁₀(max(|score|, 1)) + createdAt / 45000\` so recent
posts are not buried by old ones. Both values are maintained transactionally on
write, so the feed is a plain indexed \`ORDER BY\`.

### Pagination

Feeds and threads use **keyset** pagination: follow
\`meta.pagination.nextCursor\` and never construct a cursor by hand. Directories
use page/limit with a total.
`.trim();

export function buildOpenApiDocument(app: INestApplication, config: AppConfig): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('DevLink API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0.0')
    .setContact('DevLink', 'https://github.com', 'hello@devlink.dev')
    .setLicense('MIT', 'https://opensource.org/licenses/MIT')
    .addServer(`http://localhost:${config.port}/${config.apiPrefix}`, 'Local development')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Paste the `accessToken` returned by /auth/login or /auth/register.',
      },
      'bearer',
    )
    .addCookieAuth(ACCESS_TOKEN_COOKIE, { type: 'apiKey', in: 'cookie' }, ACCESS_TOKEN_COOKIE)
    .addCookieAuth(REFRESH_TOKEN_COOKIE, { type: 'apiKey', in: 'cookie' }, REFRESH_TOKEN_COOKIE)
    .addTag('Auth', 'Registration, sign-in and refresh-token rotation')
    .addTag('Posts', 'Create, read and rank posts')
    .addTag('Comments', 'Threaded comments and replies')
    .addTag('Reactions', 'Likes and dislikes on posts and comments')
    .addTag('Developers', 'Profiles, skills and work history')
    .addTag('Tags', 'Topic tags')
    .addTag('Health', 'Liveness and readiness probes')
    .build();

  // `cleanupOpenApiDoc` turns the zod-generated schemas into proper OpenAPI
  // components, resolving nested `$defs` and recursive references.
  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, builder), { version: '3.0' });
}

export function setupSwagger(app: INestApplication, config: AppConfig): void {
  const document = buildOpenApiDocument(app, config);

  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
    yamlDocumentUrl: 'api/docs-yaml',
    customSiteTitle: 'DevLink API — reference',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'list',
      filter: true,
      tagsSorter: 'alpha',
      tryItOutEnabled: true,
      // Send cookies on "Try it out" so a browser session works without a token.
      withCredentials: true,
    },
  });
}
