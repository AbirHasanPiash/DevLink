# AI usage

An honest account of how this project was built, what was accepted, what was thrown away, and
where the machine was wrong.

---

## 1. Tools used

| Tool                                    | Role                                                                                                                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Claude Code** (Opus)                  | The primary tool. Architecture discussion, implementation, refactoring, tests, docs. Run in an agentic loop with shell, file and browser access, so it could execute what it wrote. |
| **Terminal / curl / psql**              | Every claim it made was checked by running it — the API was exercised endpoint by endpoint, and the SQL was inspected directly in PostgreSQL.                                       |
| **PostgreSQL `EXPLAIN`, Prisma Studio** | Verifying that indexes were actually used and that the counter columns held what they claimed.                                                                                      |

No autocomplete-style assistant was used. The workflow was deliberate: decide, instruct,
inspect, correct.

---

## 2. How the agent was instructed

The productive pattern was **decide the architecture first, then delegate the writing**. Vague
prompts produced plausible, generic code; prompts that named the constraint produced code worth
keeping.

A representative sequence, in order:

> **1 — Frame the problem, not the solution.**
> "The feed is ranked and reorders as votes arrive. Compare `OFFSET` against keyset pagination
> for this specific case, including what each does when a row moves between page 1 and page 2.
> Then pick one and tell me what it costs."

> **2 — Force the correctness argument before the code.**
> "Counters will be denormalised onto `posts`. Two users like the same post at the same
> millisecond. Walk me through read-modify-write, then through a single self-referencing
> `UPDATE`, under READ COMMITTED. Which one loses a vote, and exactly why?"
>
> This is the prompt that produced the correct implementation. Asked to "write a service that
> increments the like count", it wrote the read-modify-write version — the one that silently
> drops votes. Made to reason about isolation levels first, it wrote the single-statement
> version _and_ explained EvalPlanQual re-evaluation.

> **3 — Name the invariant, then ask for enforcement at the lowest possible layer.**
> "A reaction targets exactly one post OR one comment, never both. A reply's parent must live on
> the same post as the reply. Enforce both in the database, not in application code, and explain
> what each constraint does when application code has a bug."

> **4 — Ask for the failure modes, not the happy path.**
> "Refresh-token rotation with reuse detection. Now: two browser tabs refresh at the same
> moment. What happens? What is the standard mitigation, and what does that mitigation cost in
> security terms?"

> **5 — Review by adversarial question.**
> "You gave the just-rotated token a 20-second grace window. I revoke a whole family because I
> detected theft. What happens when the attacker presents the newest token five seconds later?"
>
> This one found a real bug. See §4.

> **6 — Refuse the first answer when it is generic.**
> "This empty state says 'No results found'. Rewrite every empty state in the app to say what
> happened, why, and what to do next. If you cannot name a next action, the state is in the
> wrong place."

---

## 3. What was reviewed, rejected or rewritten

### Rejected outright

**Read-modify-write counters.** The first implementation loaded the post, added one in
JavaScript, and wrote it back. That loses votes under concurrency and no sequential test would
ever catch it. Replaced with a single atomic `UPDATE` whose `SET` expressions reference the
column being updated, and backed by an e2e test that fires eight simultaneous likes.

**`localStorage` for the access token.** The default suggestion, and the default in most
tutorials. Rejected: any script on the origin — including whatever analytics tag gets added next
quarter — can read it. Replaced with httpOnly cookies plus `SameSite=Lax`, with bearer-token
support retained for Swagger and scripted clients.

**A `POST /posts/:id/like` toggle endpoint.** Rejected because it cannot be retried safely: after
a network timeout the client cannot know whether the flip happened, which is exactly the
situation an optimistic UI creates. Replaced with idempotent `PUT` / `DELETE`, which also made
the client simpler — the toggle became "which verb do I send".

**A `(targetType, targetId)` polymorphic reaction table.** This is what the brief's suggested
data model implies, and it is what the agent proposed. Rejected: it throws away referential
integrity and cascade deletes. Replaced with two nullable foreign keys plus a `CHECK` constraint
enforcing that exactly one is set — same flexibility, real integrity.

**A generated `tsvector` column.** Proposed for full-text search. Rejected after checking how
Prisma's migration diff handles generated columns: the risk of the migration engine deciding to
"fix" the column on a later `migrate dev` was not worth it. Replaced with a plain `tsvector`
column maintained by a trigger, which Prisma's diff ignores entirely.

**Reactive state sync via `useEffect`.** The reaction bar originally synced props into state in
an effect. React's own compiler lint flags this, correctly — it causes a second commit and a
window where the two disagree. Rewritten to adjust state during render, which is React's
documented pattern for exactly this.

### Rewritten substantially

**Every empty state, error message and hint string.** The first pass produced "No results
found", "An error occurred", "Invalid input". All rewritten to say what happened and what to do
next. Error states now also surface the `requestId`, which is the one string that turns a
support message into a log query.

**The ranking explanation.** The first version restated the formula. Rewritten to explain _why_
the logarithm and the linear time term are there, and what changing `GRAVITY` actually does.
The same explanation now lives in three places that cannot drift: the code comment, the README,
and a seeded post that argues the point.

**The seed data.** The first attempt was `faker` lorem ipsum. Replaced with ten real developer
personas and twenty hand-written technical posts, because the ranking, excerpt, reading-time and
full-text-search features are only visibly working if the data they operate on is readable. The
posts argue with each other in the comments.

**Test names.** The generated tests were named `should work correctly`. Rewritten so each name
states the behaviour being protected — `"never graces a token killed by an earlier theft
detection"`, `"survives a burst of concurrent reactions without losing a vote"`. A test name is
documentation that runs.

### Accepted with minor edits

The NestJS module wiring, the Prisma schema field lists, the Tailwind token scaffolding, the
Radix primitive wrappers, and the bulk of the OpenAPI decorators. Mechanical, high-volume, and
exactly what an agent is good at — reviewed for shape and consistency rather than rewritten.

---

## 4. Bugs caught and fixed

### 4.1 The security fix that was not secure (found by review)

**What the agent wrote.** Refresh-token rotation with reuse detection: a replayed token outside
a 20-second grace window revokes the entire token family. Textbook, and it looked right.

**How it was caught.** By asking an adversarial question rather than reading the code: _"I have
just revoked a family because I detected theft. What happens when the attacker presents the
newest token from that family five seconds later?"_

Testing it confirmed the worst answer:

```
replay outside grace:              REFRESH_TOKEN_INVALID — session ended for security reasons
newest token after family revoke:  still valid          ← the family revocation did nothing
```

**Why it happened.** `revokeFamily()` set `revokedAt = now()` on every live token. The rotation
handler then treated _any_ token revoked within the grace window as a race rather than a theft —
including the one it had just revoked a millisecond earlier as part of the theft response. The
grace window, added to fix a real usability problem, had quietly disabled the security control
it sat next to.

**The fix.** Every token now records _why_ it was revoked
(`ROTATED | LOGOUT | REUSE_DETECTED | SESSION_REVOKED`), and the grace window applies **only** to
`ROTATED`. A token killed by logout or by theft detection is dead the instant it is revoked.
This needed a schema change, a migration, and three regression tests that assert each revocation
reason behaves correctly.

```
replay outside grace:              REFRESH_TOKEN_INVALID — ended for security reasons
newest token after family revoke:  REFRESH_TOKEN_INVALID — this session has ended  ✓
```

The general lesson: a mitigation for a usability problem can silently invalidate the security
property it was bolted onto. The interaction between two correct-looking features is where the
bug lives, and only an adversarial question finds it.

### 4.2 The bodyless refresh (found by running the real flow)

**Symptom.** The web app rendered every server-side page as signed-out after the access token
expired, even with a perfectly valid refresh cookie.

**Diagnosis.** Reproduced with `curl` against the API directly:

```
POST /api/v1/auth/refresh   Cookie: devlink_rt=…      (no body)
→ 400  VALIDATION_FAILED  "Invalid input: expected object, received undefined"
```

Express leaves `req.body` as `undefined` when a request carries no body at all — which is not
the same as an empty object. The validation pipe saw `undefined` and rejected it. Every unit
test passed, because every unit test called the service directly and never went through Express.
The e2e tests passed too, because they all sent a body.

The endpoint that broke is the single most-executed authenticated request in the product: the
browser's cookie-only refresh, which by definition has nothing to put in a body.

**The fix.** A small middleware that normalises `req.body` to `{}`, which fixes every
optional-body endpoint at once (`/auth/logout` had the same latent bug). It was deliberately
placed in the **module** pipeline rather than in `main.ts`, so the e2e suite exercises exactly
the behaviour the server ships — the first draft put it in `bootstrap()`, where the tests could
not see it, and the regression test caught that immediately.

**The general lesson:** unit tests that mock the transport cannot find transport bugs. This was
only visible by driving the real HTTP path the browser drives.

### 4.3 Route-level `loading.tsx` broke every 404 (found by an end-to-end smoke test)

**Symptom.** `/posts/does-not-exist` rendered the correct "That page does not exist" screen —
with an HTTP **200**. So did every other missing developer, post and tag. The only route that
returned a real 404 was one that matched no file at all.

**Diagnosis.** Next.js commits the HTTP status as soon as it flushes the first bytes. A
route-level `loading.tsx` creates a Suspense boundary _around_ the page, so the fallback flushes
— committing 200 — before the page body has had a chance to call `notFound()`. The root
`app/loading.tsx` cascaded to every nested route, so one file silently broke 404s across the
whole app.

**The fix, and why it is an improvement rather than a workaround.** The loading boundaries were
moved _inside_ the pages: the post page awaits the post (so `notFound()` resolves before
anything flushes) and then streams the comment thread behind its own `<Suspense>`; the feed
awaits the feed and streams the sidebar's two extra round trips. The status codes are now
correct **and** the pages stream more granularly than they did before — the post is readable
before the discussion has loaded.

This one was invisible in code review and in every test that only asserted page content. It only
showed up because the smoke test asserted the _status code_ as well as the markup.

### 4.4 The session that silently signed itself out (found by the same test)

Halfway through the smoke run, `/settings` and `/posts/new` started redirecting to sign-in for a
session that was demonstrably valid.

The cause was two compounding issues. The root layout resolves the session on every render, and
pages that guard on it resolved it _again_ — two `/auth/me` calls per protected page view, plus
the page's own data. That volume tripped the API's rate limiter, and `getServerSession()` was
catching _every_ error as "not signed in", so a `429` looked exactly like a logout.

Fixed on both sides: `getServerSession()` is now wrapped in React's `cache()` so a request
resolves the session once no matter how many components ask, and it now distinguishes a genuine
401 from an API failure — both still render as a guest, which is the safe fallback, but the
latter is logged instead of vanishing. The default rate limit was also raised, because a single
page view legitimately costs several API calls and 120/minute throttled ordinary browsing from a
shared IP long before it throttled anything abusive.

### 4.5 Smaller ones

- **`Prisma.join([])` threw on an empty array**, so full-text search 500'd whenever no filters
  were applied — the common case. Found by running the endpoint rather than reading it.
- **`prisma migrate dev` tried to drop a hand-written unique index** used by the composite
  foreign key that pins a reply to its post. The index had been created in raw SQL, which meant
  Prisma's diff did not know it should exist. Fixed by declaring it in `schema.prisma` so
  Prisma owns it, leaving only the genuinely un-modellable objects (CHECK constraints, the
  trigger) in hand-written SQL.
- **`tsc --incremental` kept the build cache outside `dist`**, so deleting `dist` produced a
  build that "succeeded" while emitting nothing. Fixed by moving `tsBuildInfoFile` into `dist`.
- **Diacritics were being stripped from slugs**, turning `Café` into `caf`. The generated
  regex matched the base letter as well as the combining mark. Fixed and covered by a test.

---

## 5. What the agent was good and bad at

**Good at:** mechanical breadth (38 documented endpoints, consistent DTOs, exhaustive
`ApiResponse` decorators), remembering to wire the tenth thing the same way as the first nine,
writing the boring-but-necessary tests, and — when pushed — producing genuinely correct
concurrency reasoning.

**Bad at, without pressure:** it reaches for the _common_ solution rather than the _correct_ one.
`localStorage` for tokens, read-modify-write counters, `OFFSET` pagination, `useEffect` for
derived state. Every one of those is the most frequent pattern in its training data and the
wrong choice here. It also writes filler prose by default — "No results found", "should work
correctly" — unless told that every string a user reads is part of the product.

**The thing that mattered most:** running everything. Three of the four real bugs above were
invisible in the code and obvious the moment the actual request was made. An agent that can only
write is an autocomplete; an agent that can run what it writes, and is asked to, is worth having.
