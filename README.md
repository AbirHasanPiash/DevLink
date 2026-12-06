<div align="center">

# DevLink

**A community for working developers.** Write about what you shipped, argue about how,
and keep a profile that shows what you can actually do.

Threaded discussions · reactions that decide the ranking · developer profiles with real
skills and work history · full-text search · a documented, versioned REST API.

[Quick start](#quick-start) · [Architecture](#architecture) · [Ranking](#ranking) ·
[API](#the-api) · [Testing](#testing) · [Limitations](#assumptions-and-known-limitations)

</div>

---

## What this is

DevLink is a small, complete social platform built around one idea: **the posts worth reading
are the ones people argue about**. Reactions and comments feed a single ranking number that
decides the feed, and that number is maintained transactionally on every write, so the feed is
a plain indexed `ORDER BY` rather than an aggregation over the whole reactions table.

| Capability    | What it does                                                                       |
| ------------- | ---------------------------------------------------------------------------------- |
| **Posts**     | Markdown, syntax-highlighted, with derived excerpt, reading time and a stable slug |
| **Comments**  | Threaded up to 5 levels, sorted by best/newest/oldest, keyset-paginated            |
| **Replies**   | Nested with parent/child links, enforced by a composite foreign key                |
| **Reactions** | Like/dislike on posts _and_ comments, one per user per target (database-enforced)  |
| **Profiles**  | Skills with proficiency levels, work history timeline, availability, reputation    |
| **Ranking**   | Hot / Top / New / Discussed, all driven by one documented formula                  |
| **Search**    | PostgreSQL full-text search over titles and bodies, ranked by relevance            |
| **Tags**      | Free-form, normalised server-side, with a live "trending topics" list              |

---

## Quick start

**Requirements:** Node 20.11+, [pnpm](https://pnpm.io) 9+, and Docker (for PostgreSQL).

```bash
pnpm install     # install the workspace
pnpm run setup   # create .env files, start PostgreSQL, migrate, seed
pnpm dev         # run the API and the web app together
```

That is the whole thing. `pnpm run setup` is idempotent — it never overwrites an existing `.env`,
it generates real JWT secrets on first run, and it waits for PostgreSQL before migrating.

> **Why `run`?** Plain `pnpm setup` is pnpm's own built-in command (it configures pnpm itself),
> and pnpm runs built-ins ahead of `package.json` scripts with the same name, so it never reaches
> this script. It prints "No changes to the environment were made" and creates nothing.

|                                |                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| Web app                        | <http://localhost:3000>                                                                            |
| API                            | <http://localhost:4000/api/v1>                                                                     |
| **API reference (Swagger UI)** | **<http://localhost:4000/api/docs>**                                                               |
| OpenAPI document               | <http://localhost:4000/api/docs-json> · also committed at [`docs/openapi.json`](docs/openapi.json) |
| Prisma Studio                  | `pnpm db:studio`                                                                                   |

### Signing in

The seed creates ten developers with real profiles, twenty hand-written posts, sixty-nine
threaded comments and a few hundred reactions. Every seeded account uses the same password:

```
ada@devlink.dev        Passw0rd!Dev
linh@devlink.dev       Passw0rd!Dev
marco@devlink.dev      Passw0rd!Dev      (…and seven more)
```

The sign-in page has a one-click **Sign in as Ada** button outside production.

### Not using Docker?

Point `DATABASE_URL` in `apps/api/.env` at any PostgreSQL 14+ server and run `pnpm run setup`
again. Nothing else changes.

> **Why port 5433?** The compose file maps PostgreSQL to `5433` on the host so DevLink never
> collides with a PostgreSQL you already have running on `5432`. Override with `POSTGRES_PORT`.

---

## Tech stack

| Layer        | Choice                                                                | Why                                                                                                                 |
| ------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript                         | Server Components render the feed with the viewer's own reaction state already resolved — no post-hydration flicker |
|              | Tailwind CSS 4, Radix UI primitives                                   | CSS-first design tokens; unstyled accessible primitives instead of a component library to fight                     |
|              | TanStack Query 5                                                      | Optimistic mutations with real rollback, infinite queries, cache invalidation                                       |
|              | react-hook-form + zod                                                 | The _same_ schemas the API validates against                                                                        |
| **Backend**  | NestJS 11, TypeScript                                                 | Modules, DI, guards, interceptors — structure that survives growth                                                  |
|              | Prisma 7 (driver adapters, no Rust engine)                            | Type-safe queries, first-class migrations, raw SQL where it earns it                                                |
|              | Passport JWT + Argon2id                                               | Short-lived access tokens, rotating refresh tokens, memory-hard hashing                                             |
|              | Swagger / OpenAPI 3.0                                                 | Generated from the same zod schemas that validate requests                                                          |
| **Database** | PostgreSQL 17                                                         | Relational integrity, `tsvector` full-text search, atomic counter updates                                           |
| **Shared**   | `@devlink/contracts` (zod)                                            | One schema definition drives validation, OpenAPI _and_ client types                                                 |
| **Tooling**  | pnpm workspaces, ESLint 9 flat config, Prettier, Jest, Vitest, Docker |                                                                                                                     |

### Repository layout

```
DevLink/
├── apps/
│   ├── api/                  NestJS REST API
│   │   ├── prisma/           schema, migrations, seed, recount script
│   │   ├── src/
│   │   │   ├── auth/         registration, login, refresh-token rotation
│   │   │   ├── posts/        feed, ranking, keyset cursors, full-text search
│   │   │   ├── comments/     threading, reply previews, soft deletes
│   │   │   ├── reactions/    idempotent like/dislike on posts and comments
│   │   │   ├── developers/   profiles, skills, work history
│   │   │   ├── counters/     the single place ranking values are written
│   │   │   ├── common/       envelope, error filter, guards, pagination, utils
│   │   │   └── config/       zod-validated environment
│   │   └── test/             end-to-end suite against a real database
│   └── web/                  Next.js web client
│       └── src/
│           ├── app/          routes (feed, post, profile, settings, auth)
│           ├── components/   ui primitives + feature components
│           ├── lib/          API client, query keys, session, utils
│           └── proxy.ts      silent session refresh before server rendering
├── packages/
│   └── contracts/            zod schemas + inferred types shared by both apps
├── docs/                     architecture notes, generated OpenAPI document
└── scripts/                  setup, database wait, OpenAPI validation
```

---

## Architecture

### One contract, three consumers

`packages/contracts` holds every request and response schema as a zod object. Each schema is
written once and then:

1. becomes a validated NestJS DTO through `createZodDto()`,
2. is rendered into the OpenAPI document served at `/api/docs`,
3. types the browser API client and the `react-hook-form` resolvers.

A contract change that breaks the client is a **compile error**, not a production surprise.
The password rules the sign-up form shows are literally the rules the server enforces.

### Every response has the same shape

Produced centrally — a Nest interceptor for success, an exception filter for failure — so it
cannot drift between endpoints:

```jsonc
// success
{
  "success": true,
  "data": { },
  "message": "Post published",          // optional
  "meta": {
    "requestId": "01JMV5R4H0Z4W3Q7C2S6N8K1TQ",
    "timestamp": "2026-02-11T09:30:00.000Z",
    "pagination": { }                    // on list endpoints
  }
}

// failure
{
  "success": false,
  "statusCode": 400,
  "code": "VALIDATION_FAILED",           // stable, machine-readable
  "message": "Title must be at least 8 characters",
  "errors": [{ "field": "title", "code": "too_small", "message": "…" }],
  "meta": { "requestId": "01JMV5R4H0…", "timestamp": "…", "path": "/api/v1/posts" }
}
```

Clients branch on `code`, never on message text. `errors[].field` maps directly onto a form
input, which is how the sign-up and composer forms highlight the right box. `requestId` is
echoed in the `x-request-id` header, appears on every log line for that request, and is shown
to the user in error states — one string ties a bug report to the logs.

### Authentication

Two credible clients, one API:

- **Browsers** get httpOnly cookies (`devlink_at`, `devlink_rt`). Nothing on the page can read
  a token, so an XSS bug cannot exfiltrate one. `SameSite=Lax` plus a JSON-only API covers CSRF
  without a separate token, and the refresh cookie is path-scoped to `/api/v1/auth` so it is
  never sent on ordinary requests.
- **Scripted clients** (Swagger's _Authorize_, tests, CI) send `Authorization: Bearer <token>`.

**Refresh-token rotation with reuse detection.** A login starts a token _family_. Every refresh
issues a new token and revokes the presented one, so each refresh token works exactly once.
Only a SHA-256 digest is stored, never the token. If a spent token reappears, the whole family
is revoked — attacker and victim both get signed out.

Two details that most implementations miss, and both are tested:

- **A race is not a theft.** Two tabs refreshing at the same moment would otherwise trip the
  alarm. A token replayed within `REFRESH_REUSE_GRACE_MS` of _its rotation_ is treated as a
  race and served normally.
- **The grace window only applies to rotation.** Every row records _why_ it was revoked, so a
  token killed by logout or by an earlier theft detection is dead immediately — otherwise
  revoking a compromised family would have been pointless, because its newest token would still
  be inside its own grace window.

**Server-rendered sessions.** A React Server Component cannot set cookies, so an expiring access
token would render a signed-in user as a guest. `apps/web/src/proxy.ts` runs before rendering,
notices a token within 30 seconds of expiry, exchanges the refresh cookie for a new pair, and
rewrites both the request and the response. It only calls the API when the token is actually
about to expire, so almost every navigation costs nothing.

---

## Ranking

Two numbers live on every post, written **inside the same transaction** as the reaction or
comment that changed them.

### 1. `score` — the brief's formula, unchanged

```
score = (likes − dislikes) + (commentCount × COMMENT_WEIGHT)      // COMMENT_WEIGHT = 2
```

A comment is a stronger signal that a post is worth reading than a passing like, so it is worth
twice as much. This drives the **Top** feed (tie-broken by newest first) and is the number the
UI shows as a post's score.

### 2. `hotScore` — score blended with recency

```
hotScore = sign(score) × log₁₀(max(|score|, 1))
         + (createdAtSeconds − EPOCH) / GRAVITY        // EPOCH = 2024-01-01, GRAVITY = 45 000
```

This drives the default **Hot** feed.

- The **logarithm** means the first handful of votes matter far more than the hundredth, so a
  fresh post is not buried under an old one that accumulated hundreds of votes.
- The **linear time term** is a constant head start for newer posts. With `GRAVITY = 45 000`
  (12.5 hours), a post needs roughly one extra order of magnitude of score to out-rank a post
  published half a day later.
- Because time is fixed at creation and enters additively, `hotScore` **only changes when the
  score changes**. No background re-ranking job, and it stays valid as a keyset pagination key.

This is the Reddit "hot" formulation, adapted to DevLink's score. You can watch it work in the
seeded data: a 13-point post from today sits above a 22-point post from two days ago.

### Sort modes

| Sort            | Order                                    | Index                                      |
| --------------- | ---------------------------------------- | ------------------------------------------ |
| `hot` (default) | `hotScore DESC, id DESC`                 | `(hotScore desc, id desc)`                 |
| `top`           | `score DESC, createdAt DESC, id DESC`    | `(score desc, createdAt desc, id desc)`    |
| `new`           | `createdAt DESC, id DESC`                | `(createdAt desc, id desc)`                |
| `discussed`     | `commentCount DESC, score DESC, id DESC` | `(commentCount desc, score desc, id desc)` |

### Why the counters are safe

Denormalised counters are only defensible if you can prove them. Two things make that true here:

**Every update is one atomic SQL statement.**

```sql
UPDATE "posts" SET
  "likeCount" = "likeCount" + $1,
  "score"     = ("likeCount" + $1) - ("dislikeCount" + $2) + ("commentCount" + $3) * 2,
  "hotScore"  = (…)::double precision
WHERE "id" = $7::uuid
RETURNING …
```

Under PostgreSQL's READ COMMITTED isolation, a concurrent writer blocks on the row lock and the
`SET` expressions are then **re-evaluated against the updated row**, so simultaneous votes can
never lose an increment. Splitting this into read-compute-write — or moving the arithmetic into
a `FROM` subquery — silently drops votes, and no sequential test would ever catch it. There is
an end-to-end test that fires eight simultaneous likes and asserts the count is exactly eight.

**There is a way to prove them.** `pnpm db:recount` rebuilds every counter from the source rows,
and the e2e suite runs it after exercising the API and asserts nothing changed.

---

## The API

Swagger UI is at **<http://localhost:4000/api/docs>** with _Try it out_ enabled. Sign in through
`POST /auth/login`, paste the returned `accessToken` into **Authorize**, and every protected
route is callable from the browser.

<details>
<summary><strong>Route summary</strong> (38 operations, fully documented in Swagger)</summary>

| Method           | Path                                         |                                                                        |
| ---------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `POST`           | `/auth/register`                             | Create an account, start a session                                     |
| `POST`           | `/auth/login`                                | Sign in with email **or** username                                     |
| `POST`           | `/auth/refresh`                              | Rotate the token pair (cookie or body)                                 |
| `POST`           | `/auth/logout`                               | Revoke the refresh token, clear cookies                                |
| `GET`            | `/auth/me`                                   | The signed-in developer                                                |
| `GET`            | `/auth/availability`                         | Live username/email availability check                                 |
| `GET`            | `/posts`                                     | Ranked feed — `sort`, `tag`, `author`, `q`, `liked`, `cursor`, `limit` |
| `POST`           | `/posts`                                     | Publish a post                                                         |
| `GET`            | `/posts/:idOrSlug`                           | Read a post                                                            |
| `PATCH` `DELETE` | `/posts/:id`                                 | Edit / delete your own post                                            |
| `PUT` `DELETE`   | `/posts/:id/reaction`                        | Set / clear your reaction                                              |
| `GET` `POST`     | `/posts/:idOrSlug/comments`                  | Thread / add a comment or reply                                        |
| `GET`            | `/comments/:id` · `/comments/:id/replies`    | One comment · its replies                                              |
| `PATCH` `DELETE` | `/comments/:id`                              | Edit / delete your own comment                                         |
| `PUT` `DELETE`   | `/comments/:id/reaction`                     | Set / clear your reaction                                              |
| `GET`            | `/developers`                                | Directory — `q`, `skill`, `availableForWork`, `sort`, `page`           |
| `GET`            | `/developers/:username` · `/:username/posts` | Public profile · their posts                                           |
| `GET` `PATCH`    | `/developers/me`                             | Your own profile (includes your email)                                 |
| `GET` `POST`     | `/developers/me/skills`                      | List / add a skill                                                     |
| `PATCH` `DELETE` | `/developers/me/skills/:id`                  | Update / remove a skill                                                |
| `PUT`            | `/developers/me/skills/order`                | Reorder skills                                                         |
| `GET` `POST`     | `/developers/me/experiences`                 | List / add a role                                                      |
| `PATCH` `DELETE` | `/developers/me/experiences/:id`             | Update / remove a role                                                 |
| `GET`            | `/tags` · `/tags/:slug`                      | Trending tags · one tag                                                |
| `GET`            | `/health` · `/health/ready`                  | Liveness · readiness (checks the database)                             |

</details>

### Two design decisions worth calling out

**Reactions are idempotent, not toggles.** `PUT /posts/:id/reaction {type}` means "my reaction
_is_ this", and `DELETE` means "I have no reaction". Re-sending the same PUT is a no-op rather
than a flip, so a double click, a retried request or a duplicated optimistic update can never
leave the UI and the database disagreeing. The "click Like again to un-like" gesture is the
_client_ choosing the verb — a UI concern, not a protocol one. A toggle endpoint cannot be
retried safely: after a network timeout the client has no way to know whether the flip happened.

**Feeds use keyset pagination, directories use offset.** A feed reorders under the reader as
votes arrive, and `OFFSET` responds by showing duplicates and skipping rows. Every feed cursor
carries the full sort key — including `id` as a unique tie-breaker — plus the sort it was minted
for, so switching sorts mid-scroll is rejected loudly instead of silently returning nonsense.
The developer directory is stable enough that page numbers are meaningful and a visible total is
genuinely useful, so it uses `page`/`limit`.

---

## Environment variables

Names only — **never commit real values**. `pnpm run setup` creates all three files from the
`.env.example` templates and generates real JWT secrets.

### `apps/api/.env`

| Variable                                       | Default                 | Purpose                                                               |
| ---------------------------------------------- | ----------------------- | --------------------------------------------------------------------- |
| `NODE_ENV`                                     | `development`           | `development` · `test` · `production`                                 |
| `PORT`                                         | `4000`                  | HTTP port                                                             |
| `API_PREFIX`                                   | `api/v1`                | Prefix for every route                                                |
| `LOG_LEVEL`                                    | `info`                  | pino level                                                            |
| `DATABASE_URL`                                 | —                       | **Required.** PostgreSQL connection string                            |
| `DATABASE_POOL_MAX`                            | `10`                    | Connection pool size                                                  |
| `JWT_ACCESS_SECRET`                            | —                       | **Required**, ≥32 chars                                               |
| `JWT_REFRESH_SECRET`                           | —                       | **Required**, ≥32 chars, must differ from the access secret           |
| `JWT_ACCESS_TTL`                               | `15m`                   | Access token lifetime                                                 |
| `JWT_REFRESH_TTL`                              | `30d`                   | Refresh token lifetime                                                |
| `REFRESH_REUSE_GRACE_MS`                       | `20000`                 | Window in which replaying a just-rotated token is a race, not a theft |
| `COOKIE_DOMAIN`                                | `localhost`             | Cookie `Domain` (omitted for `localhost`)                             |
| `COOKIE_SECURE`                                | `false`                 | `true` in production (HTTPS only)                                     |
| `COOKIE_SAME_SITE`                             | `lax`                   | `lax` · `strict` · `none` (`none` requires `COOKIE_SECURE=true`)      |
| `CORS_ORIGINS`                                 | `http://localhost:3000` | Comma-separated allowed origins                                       |
| `THROTTLE_TTL_MS` / `THROTTLE_LIMIT`           | `60000` / `300`         | General rate limit                                                    |
| `AUTH_THROTTLE_TTL_MS` / `AUTH_THROTTLE_LIMIT` | `300000` / `20`         | Stricter bucket for auth routes                                       |
| `SWAGGER_ENABLED`                              | `true`                  | Serve `/api/docs`                                                     |

Every variable is parsed by a zod schema at boot. A typo fails immediately with a readable
message listing _every_ problem, rather than surfacing as a mysterious 500 an hour later.
Production additionally refuses to start with the development secrets still in place.

### `apps/web/.env.local`

| Variable               | Purpose                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`  | API origin the **browser** calls — must be reachable from the user's machine                       |
| `INTERNAL_API_URL`     | API origin the **Next server** calls (RSC and proxy) — e.g. `http://api:4000/api/v1` inside Docker |
| `NEXT_PUBLIC_SITE_URL` | Public site URL, used for canonical links and social cards                                         |

### Root `.env` (docker compose only)

`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, and — for the optional
`full` profile — `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `COOKIE_DOMAIN`.

---

## Testing

```bash
pnpm test            # every unit test, both apps
pnpm test:api        # 173 backend unit tests
pnpm test:e2e        # 29 integration tests against a real PostgreSQL
pnpm test:cov        # backend coverage report
pnpm lint            # ESLint, both apps
pnpm typecheck       # tsc --noEmit, every package
```

**217 tests.** The unit suite covers the ranking formula, the keyset cursors, markdown excerpt
and reading-time derivation, slug generation, the reaction state machine, comment threading and
depth limits, refresh-token rotation and theft detection, the profile date rules, environment
validation and the error-envelope mapping.

The e2e suite runs against a real database (created automatically as `devlink_test` — it never
touches your development data) and covers what unit tests deliberately cannot:

- the ranking SQL agrees with the TypeScript formula to six decimal places,
- eight simultaneous likes produce exactly eight likes,
- a full recount after exercising the API changes nothing (no counter drift),
- keyset pagination walks the whole feed with no duplicates and no gaps,
- full-text search does not 500 on `"unbalanced quote`, `it's & | !` or `-only-negation`,
- the database rejects a reaction targeting both a post and a comment, a second reaction from
  the same user, and any attempt to drive a counter negative,
- refresh-token theft detection revokes the whole family,
- a bodyless cookie-only refresh works (see [`AI_USAGE.md`](AI_USAGE.md) — this was a real bug).

---

## Everyday commands

| Command                                 |                                                       |
| --------------------------------------- | ----------------------------------------------------- |
| `pnpm dev`                              | API and web app together, both watching               |
| `pnpm build`                            | Production build of contracts, API and web            |
| `pnpm run setup`                        | Env files, database, migrations, seed — idempotent    |
| `pnpm db:up` / `db:down`                | Start / stop the PostgreSQL container                 |
| `pnpm db:migrate`                       | Create and apply a migration                          |
| `pnpm db:reset`                         | Drop, re-migrate and re-seed                          |
| `pnpm db:seed`                          | Re-seed (truncates first; deterministic)              |
| `pnpm db:studio`                        | Prisma Studio                                         |
| `pnpm --filter @devlink/api db:recount` | Rebuild every denormalised counter from source rows   |
| `pnpm openapi`                          | Regenerate `docs/openapi.json`                        |
| `node scripts/check-openapi.mjs`        | Validate the OpenAPI document (every `$ref` resolves) |
| `pnpm format`                           | Prettier                                              |

### Fully containerised

```bash
docker compose --profile full up --build
```

Builds and runs PostgreSQL, the API and the web app. Both Dockerfiles are multi-stage: the
lockfile is copied before the source so a source-only change reuses the cached install layer,
the runtime image carries no toolchain and no dev dependencies, both run as a non-root user, and
both declare a `HEALTHCHECK`.

---

## Product notes

A few things that are not obvious from the feature list.

**The design system is two layers.** A raw palette (never used directly) and a set of semantic
roles — `canvas`, `surface`, `ink`, `accent`, `hairline` — that flip between light and dark.
Components only refer to the semantic names, so re-theming is a single-file change. Colours are
in OKLCH, which keeps perceived lightness consistent across hues.

**No web fonts.** DevLink uses the platform font stack. It is a real design choice, not a
shortcut: zero network requests, zero layout shift, no dependency on a font CDN being up, and it
looks native on every platform.

**Avatars are generated, not uploaded.** A deterministic gradient derived from the handle, with
initials on top. Every developer is visually distinct at a glance with no upload pipeline and no
third-party avatar service called on every page render.

**⌘K searches everything.** Posts, developers and tags in one palette, because searching a
developer community means three different things and making the user pick a mode first is worse.
`/` opens it too.

**Optimistic reactions with real rollback.** The reaction bar keeps only an optimistic
_override_; props stay the source of truth. When the server sends newer counts the override is
dropped during render — not in an effect — so there is no extra commit and no window where the
two disagree. A failure rolls back to exactly the state that click started from.

**The composer autosaves.** Drafts survive a closed tab, and the preview renders through the
exact same markdown pipeline as the published post. Losing a half-written post is the fastest
way to stop someone writing a second one.

**Markdown is sanitised, then highlighted.** In that order — the allow-list runs _before_ the
highlighter adds its spans, so nothing the highlighter emits can be smuggled through. Raw HTML
is never enabled.

**Accessibility is not an afterthought.** Every interactive element is reachable and labelled,
focus rings are visible and consistent, the comment thread is keyboard-navigable, live regions
announce optimistic changes, `prefers-reduced-motion` is respected, and there is a skip link.

---

## Assumptions and known limitations

Written honestly, because knowing where the edges are is part of the work.

### Deliberate scope decisions

- **No image uploads.** Avatars are generated from the handle. Real uploads mean object storage,
  signed URLs, resizing and moderation — a whole subsystem, and not what this brief is about.
- **No follows or notifications.** The feed is global. Both would be genuinely useful next
  steps; neither is in scope here, and a half-built social graph is worse than none.
- **No email.** No verification, no password reset. Both need a mail provider and a token flow
  that would add more surface than signal.
- **No moderation or admin roles.** Every developer is equal. Ownership is enforced everywhere
  (you can only edit your own content), but there is no elevated role.
- **No rich-text editor.** The composer is markdown with a live preview, which is what this
  audience wants and what keeps the stored content portable.

### Technical limitations

- **Full-text search is lexical.** PostgreSQL `tsvector` with English stemming, no typo
  tolerance and no semantic matching. `postgersql` returns nothing. `pg_trgm` would add fuzzy
  matching; a vector index would add semantics. Both are more machinery than the current corpus
  justifies, and the ceiling is documented in the search post in the seed data.
- **Search pagination is offset-based.** Relevance ordering does not give a stable keyset, so
  search pages use an internal offset behind the same cursor API, capped at 10 000. Fine for
  human search behaviour; not a bulk-export mechanism.
- **Reply previews are bounded, not complete.** A page of comments eagerly returns two levels of
  replies, three per parent. Deeper or additional replies load on demand. This keeps the
  response size bounded regardless of how pathological a thread is; the cost is a click on very
  deep threads.
- **Comment depth is capped at 5.** Deeper replies must attach higher up. This keeps threads
  renderable on a phone.
- **Reputation counts posts only**, not comment scores. It is a deliberate proxy, not a full
  reputation system.
- **Rate limiting is in-memory.** Fine for a single instance; a multi-instance deployment needs
  the Redis storage adapter (`@nestjs/throttler` supports it — it is a configuration change).
- **The access token is trusted without a database round-trip.** That is the point of a
  short-lived signed token, but it means a username change takes up to 15 minutes to appear in
  the token's claims. Anything needing live user data loads it explicitly.
- **Refresh grace window is a real trade-off.** For up to `REFRESH_REUSE_GRACE_MS` a stolen
  just-rotated token still works. Every production identity provider makes this trade; without
  it, two tabs refreshing at once would sign the user out.
- **`docs/openapi.json` is committed**, and CI fails if it is stale — but regenerating it is a
  manual `pnpm openapi` step for the author.
- **The seed is deterministic**, which means timestamps are relative to when you run it. Run
  `pnpm db:seed` again to refresh the "hot" ordering.

---

## AI usage

Built with Claude Code as the primary tool. What it was asked to do, what was rejected or
rewritten, and a real bug that was caught and fixed are documented in **[`AI_USAGE.md`](AI_USAGE.md)**.

---

## Further reading

- [`docs/architecture.md`](docs/architecture.md) — request lifecycle, data model, and the
  reasoning behind the less obvious decisions
- [`docs/openapi.json`](docs/openapi.json) — the generated OpenAPI 3.0 document
- [`AI_USAGE.md`](AI_USAGE.md) — how AI was used, reviewed and corrected

---

<div align="center">
<sub>MIT licensed.</sub>
</div>
