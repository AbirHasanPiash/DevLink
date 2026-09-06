# Architecture

Supplementary notes to the [README](../README.md): the request lifecycle, the data model, and
the reasoning behind the decisions that are not obvious from the code.

---

## 1. The shape of the system

```
┌──────────────┐   httpOnly cookies    ┌──────────────┐   pg (driver adapter)  ┌────────────┐
│   Browser    │ ────────────────────► │  NestJS API  │ ─────────────────────► │ PostgreSQL │
│              │ ◄──────────────────── │   :4000      │ ◄───────────────────── │    :5433   │
└──────┬───────┘    JSON envelopes     └──────▲───────┘                        └────────────┘
       │                                      │
       │ HTML + RSC payload                   │ cookies forwarded, server-to-server
       ▼                                      │
┌──────────────┐                              │
│ Next.js :3000│──────────────────────────────┘
│  proxy.ts    │  silent refresh before render
└──────────────┘
```

Three processes, one shared contract package. The browser never talks to the database, and the
Next.js server never talks to it either — it goes through the same public API as everyone else,
which means the API is genuinely the product surface rather than an internal detail.

---

## 2. Request lifecycle (API)

Ordered, because the order is load-bearing:

| #   | Stage                                   | What it does                                                                           |
| --- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| 1   | `helmet`, `compression`, `cookieParser` | Security headers, gzip, cookie parsing                                                 |
| 2   | `RequestContextMiddleware`              | Assigns (or adopts) a ULID request id, sets `x-request-id`                             |
| 3   | `NormalizeBodyMiddleware`               | `req.body ??= {}` — makes an _absent_ body distinguishable from a malformed one        |
| 4   | `ThrottlerGuard`                        | Rate limits before any work is done                                                    |
| 5   | `JwtAuthGuard`                          | Global. Routes are protected unless they opt out with `@Public()` or `@OptionalAuth()` |
| 6   | `ZodValidationPipe`                     | Validates body, query and params against the shared contract                           |
| 7   | Controller → Service                    | The only place domain logic lives                                                      |
| 8   | `ResponseEnvelopeInterceptor`           | Wraps the result in the success envelope, lifts pagination into `meta`                 |
| 9   | `AllExceptionsFilter`                   | Everything thrown anywhere becomes the documented error envelope                       |

**Why the guard runs before the pipe.** An unauthenticated request is rejected before the server
spends time parsing and validating a body it will never use.

**Why the guard is global.** Routes are protected by default and opt out explicitly. The failure
mode of forgetting a decorator is "too locked down", never "accidentally public" — which is the
only acceptable direction for that mistake.

**Why there is exactly one interceptor and one filter.** The envelope is the API's most visible
promise. If each controller assembled it, it would drift within a month. Producing it in one
place makes drift impossible.

---

## 3. Data model

```
User ──┬── Skill              (unique per user+name, manually ordered)
       ├── Experience         (date rules enforced in the service, on the merged row)
       ├── Post ──┬── Comment ──┬── Comment  (self-referential, depth ≤ 5)
       │          │             └── Reaction (commentId)
       │          ├── Reaction (postId)
       │          └── PostTag ──── Tag
       ├── Comment
       ├── Reaction
       └── RefreshToken       (hashed, rotated, family-scoped)
```

### Identifiers: UUID v7

Globally unique and unguessable like v4, but time-ordered — so inserts land at the right edge of
every B-tree instead of scattering random pages. Much less index bloat, and `id DESC` doubles as
a stable recency tie-breaker in every keyset cursor.

### Denormalised counters

`Post` carries `likeCount`, `dislikeCount`, `commentCount`, `score` and `hotScore`.
`Comment` carries `likeCount`, `dislikeCount`, `replyCount` and `score`.
`User` carries `postCount`, `commentCount` and `reputation`. `Tag` carries `postCount`.

All of them are written by `CountersService`, and only by `CountersService` — one file to audit.
See the README's [Ranking](../README.md#ranking) section for why every update is a single atomic
statement, and `pnpm --filter @devlink/api db:recount` for the proof.

### Constraints the database enforces

Because application code has bugs and databases do not care about your intentions:

| Constraint                                                                                          | Guarantees                                                        |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `reactions_exactly_one_target` (CHECK)                                                              | A reaction targets a post **or** a comment, never both or neither |
| `reactions_userId_postId_key` / `..._commentId_key` (UNIQUE)                                        | One reaction per user per target                                  |
| `comments_parent_same_post_fkey` (composite FK)                                                     | A reply can never escape to another post                          |
| `posts_counts_non_negative`, `comments_counts_non_negative`, `tags_post_count_non_negative` (CHECK) | No counter can go negative, whatever the application does         |
| `posts_search_vector_trigger`                                                                       | The search vector is always in step with the title and body       |

Each of these is covered by an e2e test that tries to violate it directly through Prisma,
bypassing the service layer entirely.

### Soft vs hard deletes

A comment with replies is **tombstoned** — `deletedAt` set, body cleared, reactions removed — so
the conversation hanging off it survives. A comment with no replies is removed outright. Either
way the post loses the engagement point the comment earned it, which re-ranks the post in the
same transaction.

Posts are hard-deleted; comments, reactions and tag links go with them via `ON DELETE CASCADE`,
and the author's reputation is decremented by the post's score first.

---

## 4. Pagination

### Keyset (feeds, comment threads)

A cursor is the full sort key of the last row on the page, base64url-encoded:

```jsonc
{ "s": "top", "v": 42, "w": 1770000000000, "id": "01a0688a-…" }
//   sort     score    createdAt ms         unique tie-breaker
```

The `id` is what makes the ordering _total_: without a unique final key, two posts with the same
score have no defined relative order and the page boundary wobbles between requests. The `s`
field pins the cursor to the sort it was minted for, so switching sorts mid-scroll is rejected
with a clear message rather than silently returning nonsense.

Each page fetches `limit + 1` rows. The extra row's presence is `hasMore`; no `COUNT(*)` is ever
run against the posts table.

Cursors are deliberately **not signed**. They contain no private data, and a forged cursor can
only move the reader to a different position in a public list.

### Offset (developer directory, search)

Page numbers are meaningful for a directory, and a visible total ("137 developers") is part of
what makes one useful. Search uses an internal offset behind the same cursor API because
relevance ordering does not give a stable keyset — capped at 10 000 to keep it honest.

---

## 5. Comment threading

Fetching a whole thread naively is either an N+1 or an unbounded response. Neither is
acceptable, so:

1. **Top-level comments** are keyset-paginated, sorted by `best` (score), `new` or `old`.
2. **Reply previews** come from a window function, not a `WHERE parentId IN (…)`:

   ```sql
   SELECT id FROM (
     SELECT c.id, row_number() OVER (
              PARTITION BY c."parentId" ORDER BY c."createdAt", c.id
            ) AS rn
     FROM comments c WHERE c."parentId" = ANY($1::uuid[])
   ) ranked WHERE rn <= 3
   ```

   A comment with ten thousand replies contributes exactly three rows. The naive query would
   load all ten thousand into memory to throw almost all of them away.

3. **Two levels** are previewed, so the overwhelming majority of real threads arrive complete in
   the first request while the response size stays bounded no matter how pathological the thread.
4. **Deeper replies** load on demand from `GET /comments/:id/replies`.

The tree is assembled from the flat rows in a single pass, and `hiddenReplyCount` tells the
client exactly how many replies exist that it has not been given.

---

## 6. Full-text search

A real `tsvector` column on `posts`, maintained by a trigger and indexed with GIN:

```sql
NEW."searchVector" :=
  setweight(to_tsvector('english', coalesce(NEW."title", '')), 'A') ||
  setweight(to_tsvector('english', coalesce(NEW."body",  '')), 'B');
```

Three decisions worth naming:

- **`websearch_to_tsquery`, not `to_tsquery`.** It accepts what people actually type — quoted
  phrases, `or`, `-excluded` — and does not throw a syntax error on an unbalanced quote. The
  naive version 500s the first time somebody types an apostrophe. There is a test for exactly
  that.
- **`setweight` earns its keep.** A term in the title outranks the same term in paragraph nine.
- **A trigger, not a generated column.** Prisma's migration diff does not model triggers at all,
  so this is completely stable across future `prisma migrate dev` runs. A generated column would
  be a standing risk of the migration engine deciding to "fix" it.

Matching ids come back from raw SQL ranked by `ts_rank_cd`, then are hydrated through the same
Prisma include as every other post query — so a search result is byte-identical in shape to a
feed item.

---

## 7. Frontend data flow

```
Server Component          Client Component            API
──────────────────────────────────────────────────────────────────
serverFetch()  ────────►  initialData  ────────────►  useInfiniteQuery
(cookies forwarded)       (no loading flash)          (pagination, mutations)
```

**Server Components fetch the first page**, forwarding the caller's cookies, so a server-rendered
feed already knows which posts _you_ reacted to. There is no post-hydration flicker while
personalisation catches up.

**TanStack Query owns everything after that** — infinite scroll, optimistic reactions, cache
invalidation. The server-rendered page seeds `initialData`, so the client never refetches what it
was just handed.

**Query keys are one hierarchy** (`lib/api/query-keys.ts`), nesting from general to specific, so
a single invalidation can target exactly the right slice: `posts.all` clears every feed,
`posts.detail(slug)` clears one post.

**The API client is one module** with two entry points that share a core: `client.ts` for the
browser (credentials included, single-flight 401 refresh with replay) and `server.ts` for RSC
(cookies forwarded from `next/headers`, `INTERNAL_API_URL` for private networks). Both unwrap
the envelope identically, so no caller ever touches `response.ok` or `body.success`.

**The refresh is single-flight.** Twenty components rendering at once produce one refresh call,
not twenty — parallel refreshes would rotate the token concurrently and trip the API's own reuse
detection.

---

## 8. Design system

Two layers, in `apps/web/src/app/globals.css`:

1. **A raw palette** — `--color-brand-*`, `--color-flame-*`, `--color-mint-*` — never used
   directly by a component.
2. **Semantic roles** — `canvas`, `surface`, `surface-raised`, `surface-sunken`, `hairline`,
   `ink`, `ink-muted`, `ink-subtle`, `accent`, `positive`, `negative`, `hot` — which flip
   between light and dark.

Components refer only to the semantic names, so re-theming is a single-file change. Colours are
in **OKLCH**, which keeps perceived lightness consistent across hues — a violet and an amber at
the same L actually look equally bright, which sRGB hex values do not give you.

Overlay motion is two custom utilities (`pop-in`, `overlay-in`) driven by Radix's `data-state`
attribute, rather than an animation plugin — four keyframes instead of a dependency.

---

## 9. Observability

Every request carries a ULID `requestId` that is:

- adopted from an upstream `x-request-id` header if present, so one id spans the whole chain,
- returned in the `x-request-id` response header,
- included in `meta.requestId` on every response, success or failure,
- attached to every structured log line for that request,
- **shown to the user** in error states.

That last one is the point. "Something went wrong (01JMV5R4H0Z4W3Q7C2S6N8K1TQ)" turns a support
message into a single log query.

Logs are structured JSON in production and human-readable in development, with `authorization`,
`cookie`, `set-cookie`, `password` and `refreshToken` redacted **at the logger** rather than at
each call site — because "remember not to log the request body" is a hope, not a control.

`/health` is a liveness probe; `/health/ready` additionally pings the database and is the one a
load balancer should poll.

---

## 10. Where this would go next

Honest next steps, roughly in order of value:

1. **Redis-backed rate limiting**, so the throttler works across instances. One configuration
   change; `@nestjs/throttler` already supports it.
2. **A follow graph and a personalised feed.** The ranking already exists; this is a join and a
   second feed mode.
3. **Notifications** for replies and reactions, over server-sent events. The transactional
   counter path is already the right hook point.
4. **Browser-level end-to-end tests** in CI, against the built app. Lint, typecheck, both
   existing suites, the build and an OpenAPI staleness check already run there.
5. **Trigram or vector search**, once the corpus is big enough that lexical matching visibly
   fails. The current ceiling is documented rather than hidden.
6. **Image uploads**, which means object storage, signed URLs, resizing and moderation — a whole
   subsystem, deliberately out of scope here.
