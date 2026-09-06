/**
 * Post content for the seed. Real markdown — headings, code fences, tables and
 * lists — so the renderer, excerpt generator, reading-time estimate and
 * full-text search all have something honest to work with.
 */
export interface SeedPost {
  author: string;
  title: string;
  tags: string[];
  /** Days before "now" that the post was published. Drives the Hot ranking. */
  daysAgo: number;
  body: string;
}

export const POSTS: SeedPost[] = [
  {
    author: 'ada',
    title: 'Stop paginating with OFFSET once your feed starts moving',
    tags: ['postgresql', 'performance', 'api-design'],
    daysAgo: 2,
    body: `Every feed I have inherited started with \`LIMIT 20 OFFSET 40\`. It works right up until two things are true at once: the table is big, and rows move between reads.

## The two problems

**It gets slower the further you scroll.** \`OFFSET 10000\` asks PostgreSQL to find, sort and then *throw away* ten thousand rows before it returns anything.

\`\`\`sql
EXPLAIN ANALYZE
SELECT * FROM posts ORDER BY "hotScore" DESC LIMIT 20 OFFSET 10000;
-- Limit  (cost=... rows=20) (actual time=48.201..48.219 rows=20 loops=1)
--   ->  Index Scan ... (actual rows=10020 loops=1)
\`\`\`

Ten thousand rows scanned to return twenty.

**It duplicates and skips rows.** If somebody upvotes a post while you are reading page 1, that post shifts up, everything below shifts down, and page 2 shows you a row you already saw. On a voting feed this is not an edge case; it is Tuesday.

## Keyset pagination

Remember *where you were*, not *how far in* you were:

\`\`\`sql
SELECT * FROM posts
WHERE ("hotScore", id) < ($1, $2)
ORDER BY "hotScore" DESC, id DESC
LIMIT 20;
\`\`\`

That row comparison maps straight onto an index on \`("hotScore" DESC, id DESC)\`, so the database seeks to your position and reads twenty rows. Page 10 000 costs the same as page 1.

The \`id\` matters. Without a unique tiebreaker, two posts with the same score have no defined order and the boundary between pages wobbles.

## What you give up

- No page numbers. You get "next", not "jump to page 7". For a feed that is fine; for a data table it is not.
- Cursors are tied to a sort order. Switching from *Hot* to *New* mid-scroll has to restart pagination — encode the sort in the cursor and reject mismatches loudly.
- No total count. \`SELECT count(*)\` on a large table is its own performance essay.

## Rule of thumb

| Surface | Use |
| --- | --- |
| Infinite feed, live data | Keyset |
| Admin table, "page 4 of 12" | Offset |
| Search results | Offset — relevance already reshuffles everything |

Reach for offset when a human needs page numbers. Reach for keyset when a human is scrolling.`,
  },
  {
    author: 'linh',
    title: 'The accessibility bugs that automated tools will never find',
    tags: ['accessibility', 'react', 'frontend'],
    daysAgo: 4,
    body: `axe-core is great. It will catch your missing alt text, your 3.1:1 contrast, your unlabelled input. In my experience it catches maybe 30% of what actually breaks for real users.

Here is the other 70%, in rough order of how often I find it.

## 1. Focus that goes nowhere

You open a modal. Focus stays on the button behind it. A keyboard user tabs and lands on content they cannot see.

\`\`\`tsx
useEffect(() => {
  if (!open) return;
  const previous = document.activeElement as HTMLElement | null;
  dialogRef.current?.focus();
  return () => previous?.focus();   // ← the half everyone forgets
}, [open]);
\`\`\`

Sending focus *into* the dialog is the part people implement. Returning it when the dialog closes is the part they do not.

## 2. \`aria-label\` that overwrites useful text

\`\`\`tsx
<button aria-label="Delete">
  <TrashIcon /> Delete invoice #4021
</button>
\`\`\`

A screen reader announces "Delete, button". The invoice number — the only thing that made this button distinguishable from the eleven others on the page — is gone. \`aria-label\` replaces the content; it does not add to it.

## 3. Announcements nobody hears

Optimistic UI updates a like count instantly. Sighted users see it. Screen-reader users get nothing, because nothing was announced.

\`\`\`tsx
<span aria-live="polite" className="sr-only">
  {likeCount} likes
</span>
\`\`\`

Keep the live region mounted from the start. Inserting a live region *and* its content in the same render is a coin flip as to whether it announces.

## 4. Disabled buttons as error messaging

A submit button that is disabled until the form is valid gives the user no reason. It is also skipped by tab. Leave it enabled, submit, and move focus to the error summary.

## The actual test

Unplug your mouse. Do one task in your product. You will find more in ten minutes than a scanner finds in a year.`,
  },
  {
    author: 'marco',
    title: 'You probably do not need Kubernetes yet — and how to tell',
    tags: ['kubernetes', 'devops', 'architecture'],
    daysAgo: 7,
    body: `I run a Kubernetes platform for a living, so read the following as coming from someone with an incentive to tell you the opposite.

## The honest cost

A production-grade cluster is not \`kubectl apply\`. It is:

- ingress, TLS renewal, DNS
- secrets management that is not a base64 string in git
- a logging and metrics stack, plus somewhere to put the data
- autoscaling that does not thrash
- upgrades, quarterly, forever
- somebody who can debug a \`CrashLoopBackOff\` at 2am

That is roughly one full-time engineer, permanently. If your whole team is four people, you have just spent 25% of your capacity on infrastructure.

## When it genuinely pays off

You want Kubernetes when **at least three** of these are true:

1. More than ~15 deployable services.
2. Multiple teams that must deploy independently.
3. Real bin-packing pressure — you are paying for idle capacity.
4. Hard multi-region or multi-tenant isolation requirements.
5. You already have a platform team.

One or two of these? A managed container runtime will serve you better and cost you a fraction of the attention.

## The boring alternative

\`\`\`
Load balancer → 2-3 VMs running containers → managed Postgres
\`\`\`

Deploy by pulling a new image and restarting. Scale by resizing the VM. This handles more traffic than most people believe: a single 8-core box comfortably serves thousands of requests per second of ordinary CRUD.

## The migration is not that scary

The thing people fear — "we will have to rewrite everything later" — is not true if you do two things now:

- **Twelve-factor config.** Environment variables, no config files baked into images.
- **Stateless processes.** Sessions in Redis or a signed token, uploads in object storage.

Do those and moving to Kubernetes later is a week of YAML, not a rewrite. Do not pay for the cluster today to buy an option you can get for free.`,
  },
  {
    author: 'sam',
    title: 'What I learned writing a B-tree that actually works',
    tags: ['rust', 'databases', 'algorithms'],
    daysAgo: 11,
    body: `I spent three months writing a B-tree for a toy database. The textbook version took an afternoon. The other eighty-nine days were the parts textbooks skip.

## Node size is about your hardware, not your data

\`\`\`rust
const PAGE_SIZE: usize = 4096;   // matches the OS page and most SSD sectors
\`\`\`

Everyone knows the branching factor should be "large". Fewer people internalise *why*: a node should be exactly one unit of I/O. Reading 4KB and reading 200 bytes cost the same, so you want the fattest node that still costs one read.

## Splitting is easy; splitting the root is not

\`\`\`rust
fn split_child(&mut self, parent: &mut Node, index: usize) {
    let mid = self.order / 2;
    let mut right = Node::new(parent.children[index].is_leaf);
    right.keys = parent.children[index].keys.split_off(mid + 1);
    let promoted = parent.children[index].keys.pop().unwrap();
    parent.keys.insert(index, promoted);
    parent.children.insert(index + 1, right);
}
\`\`\`

Splitting the root is the one case that changes the tree's *height*, and it is the one case that cannot be handled in the recursive step — the root has no parent to promote into. Allocate a new root before you descend. Almost every bug I had traced back to this.

## Deletion is where the bodies are buried

Insertion has one hard case. Deletion has four, and they interact:

1. Key in a leaf with enough keys → remove it.
2. Key in a leaf that would underflow → borrow from a sibling.
3. No sibling can spare a key → merge.
4. Key in an internal node → replace with predecessor/successor, then delete *that*, which can cascade.

Case 4 recursing into cases 1–3 is what makes it feel impossible. Write the invariant down first — *every node except the root has at least ⌈order/2⌉−1 keys* — and check it after every operation in a debug build. My property test caught eleven bugs; my unit tests caught two.

## The lesson

I understood B-trees the moment I had to make one survive a crash mid-split. Reading about write-ahead logging is not the same as needing one.`,
  },
  {
    author: 'priya',
    title: 'Your ML feature is a product problem wearing a model costume',
    tags: ['machine-learning', 'product', 'engineering'],
    daysAgo: 5,
    body: `I shipped a fraud model with 0.94 AUC that the risk team refused to use. It was, by every offline metric, excellent.

## What went wrong

The model returned a score. The reviewer needed a *decision*, in under a second, with a reason they could paste into a customer email. We gave them a number between 0 and 1.

The rebuild changed nothing about the model. It changed:

- **Threshold to action.** \`0.87\` became "Hold — 3 signals". The number never appears in the UI.
- **Reasons, ranked.** The top three contributing features, in the risk team's vocabulary, not the feature store's.
- **Latency budget.** 800ms from click to full context, because that is how long a reviewer will wait before opening another tab.
- **An undo.** Reviewers make mistakes. Without a reversal path they hedge, and hedging destroys precision faster than any model flaw.

Adoption went from 0% to 91% in three weeks. Same weights.

## The checklist I use now

Before training anything:

1. Who acts on this output, and what do they do next?
2. What does the wrong answer cost, in each direction? False positives and false negatives are almost never symmetric.
3. What is the latency budget of the human, not the service?
4. How does the user override it, and does that override become training data?
5. What does the interface show when the model has no confident answer? "No prediction" is a valid, and often correct, output.

If you cannot answer these, a better model will not help. You are optimising a metric nobody downstream is looking at.`,
  },
  {
    author: 'noor',
    title: 'A short, practical threat model for a JWT auth flow',
    tags: ['security', 'authentication', 'jwt'],
    daysAgo: 9,
    body: `Most JWT advice is either "never use them" or a copy-pasted tutorial. Here is the middle: the specific things that go wrong, and what each one costs you.

## Where you put the token decides your attack surface

| Storage | XSS steals it? | CSRF risk | Works with SSR |
| --- | --- | --- | --- |
| \`localStorage\` | **Yes** | No | No |
| JS variable (memory) | Only while the tab is open | No | No |
| httpOnly cookie | **No** | Yes, unless SameSite | Yes |

\`localStorage\` is the default in tutorials and the worst option available. Any script on your origin — including the analytics tag somebody added last quarter — can read it and post it anywhere.

An httpOnly cookie with \`SameSite=Lax\` and a JSON-only API is the pragmatic answer for a browser client. Lax means the cookie is not attached to cross-site POSTs, and a JSON API that rejects \`application/x-www-form-urlencoded\` cannot be driven by a hidden form.

## Refresh tokens: rotation is not optional

A long-lived refresh token that never changes is a password with extra steps. Rotate on every use:

\`\`\`
POST /auth/refresh  (token A)
  → revoke A, issue B
POST /auth/refresh  (token A again)
  → A was already spent. Something is wrong.
\`\`\`

That second request is the interesting one. Either an attacker stole A and you got there first, or the legitimate client did and the attacker has B. You cannot tell which — so revoke the entire token family and make both parties sign in again.

**Store only a hash.** SHA-256 is right here: the token is 256 bits of CSPRNG output, so there is no low-entropy secret to brute force, and refresh runs on every page load. Argon2 would be security theatre with a latency bill.

## The one that bites everyone

Two tabs refresh at the same moment. One wins, one presents a token that was revoked 40 milliseconds ago, and your theft detection logs the user out. Allow a short grace window — 10 to 30 seconds — where replaying a *just-rotated* token is treated as a race, not an attack. Every production identity provider does this. None of the tutorials mention it.

## Things I still see in reviews

- \`alg: none\` accepted because the library defaults were not pinned.
- No \`aud\`/\`iss\` checks, so a token from the staging environment works in production.
- Access tokens with a 30-day expiry "because refresh was complicated".
- Logout that clears the cookie but never revokes the refresh token server-side.`,
  },
  {
    author: 'tomas',
    title: 'Things I wish I knew before being the only engineer',
    tags: ['startups', 'career', 'engineering'],
    daysAgo: 14,
    body: `Third startup. First one that makes money. Some of this is obvious in hindsight and none of it was obvious at the time.

## Boring stack, interesting product

I have used Elixir, Rust and a graph database in anger. This time I used TypeScript, Postgres and one deployment target — and shipped four times faster. Not because the tools are better, but because when something breaks at 11pm the answer is the first Stack Overflow result rather than a GitHub issue with two comments from 2019.

Spend your novelty budget on the product. You get one interesting technical decision. Choose it deliberately.

## Write the migration, not the abstraction

The instinct is to build the flexible version. Every abstraction I built "for later" was wrong, because I did not yet know what later looked like. Every hardcoded thing I later had to change took an afternoon.

\`\`\`ts
// what I wrote in month 2
class PricingStrategyFactory { /* 400 lines, 3 strategies, 1 ever used */ }

// what it became in month 9
const price = seats * PLAN_RATES[plan];
\`\`\`

## The unglamorous things that mattered most

- **Error tracking on day one.** You cannot fix what you never hear about. Users do not report bugs; they leave.
- **One-command local setup.** Even alone. Especially alone — you will forget, and future you is a new hire with amnesia.
- **A staging environment with real-shaped data.** Not production data. Real-*shaped*: the same volumes, the same weird unicode names, the same 4MB PDF.
- **Backups you have actually restored.** An untested backup is a belief, not a backup.

## What I would skip

Microservices. A design system. Kubernetes. 100% coverage. A custom CI runner. Every one of these cost me a week and returned nothing until we were past twenty people.

## The part nobody says

Being the only engineer is lonely in a specific way: there is nobody to tell you the thing you are about to do is stupid. Find two people outside the company who will read your pull requests. It is the highest-leverage thing I did all year.`,
  },
  {
    author: 'grace',
    title: 'The one join that cost us 84 minutes every night',
    tags: ['sql', 'data-engineering', 'performance'],
    daysAgo: 3,
    body: `Our nightly settlement model ran for 90 minutes. After the fix it ran in 6. The diff removed 400 lines and changed one join.

## The shape of the problem

\`\`\`sql
-- 90 minutes
SELECT t.*, m.merchant_name, m.country
FROM transactions t
LEFT JOIN merchants m
  ON lower(trim(m.external_id)) = lower(trim(t.merchant_ref))
WHERE t.settled_at::date = current_date - 1;
\`\`\`

Two problems, both invisible until you read the plan.

**Functions on both sides of a join predicate kill the index.** \`lower(trim(...))\` means PostgreSQL cannot use the index on \`merchants.external_id\`. It hash-joins 40 million rows against 2 million.

**\`::date\` on \`settled_at\` kills the other one.** Casting a timestamp column to \`date\` makes the index on \`settled_at\` unusable, so it seq-scans the fact table too.

## The fix

Normalise the key once, at write time, and range the timestamp:

\`\`\`sql
ALTER TABLE merchants ADD COLUMN external_key text
  GENERATED ALWAYS AS (lower(trim(external_id))) STORED;
CREATE INDEX ON merchants (external_key);

-- 6 minutes
SELECT t.*, m.merchant_name, m.country
FROM transactions t
LEFT JOIN merchants m ON m.external_key = t.merchant_key
WHERE t.settled_at >= current_date - 1
  AND t.settled_at <  current_date;
\`\`\`

A generated column is stored and indexable, so the normalisation happens once per merchant instead of once per comparison. The half-open range on \`settled_at\` uses the index and is also the only formulation that handles the daylight-saving boundary correctly.

## How to find yours

\`\`\`sql
SELECT query, mean_exec_time, calls
FROM pg_stat_statements
ORDER BY mean_exec_time * calls DESC
LIMIT 20;
\`\`\`

Sort by *total* time, not mean. The query that takes 40ms and runs two million times is a bigger fire than the one that takes 9 seconds nightly.

Then read the plan. \`EXPLAIN (ANALYZE, BUFFERS)\` and look for a Seq Scan where you expected an Index Scan. Nine times out of ten there is a function wrapped around a column.`,
  },
  {
    author: 'eli',
    title: 'We deleted 40% of our tests and quality went up',
    tags: ['testing', 'ci-cd', 'engineering'],
    daysAgo: 6,
    body: `Our CI took 34 minutes. It now takes 7. We got there by deleting 3 200 tests, and our escaped-defect rate went *down*. Here is how that is possible.

## Tests have a running cost

Every test costs you: CI minutes, a maintenance burden on every refactor, and — the expensive one — attention when it fails for a reason that is not a bug. A test earns its keep only if it will fail when the product is broken and pass when it is not.

Most of what we deleted failed that test in both directions.

## What we deleted

**Snapshot tests of implementation details.** 900 of them. They failed on every refactor and had never once caught a real regression. A snapshot of a component's entire DOM asserts nothing about behaviour; it asserts that nothing changed, which is a different and much less useful claim.

**Tests of the framework.** We had tests asserting that our ORM saved a row. That is the ORM's test suite's job.

**Duplicated coverage.** A unit test, an integration test and an e2e test all covering the same happy path. Keep the one closest to the user for the happy path; keep unit tests for the branches that are painful to reach from outside.

**Flaky tests nobody trusted.** 140 tests with a >2% failure rate. A test that fails randomly does not raise the alarm — it trains everyone to re-run the pipeline. That is worse than no test, because it costs time *and* hides real failures.

## What we kept and added

\`\`\`ts
// deleted: asserts the shape of an internal call
expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ id }));

// kept: asserts the behaviour a user depends on
const state = await reactions.setPostReaction(post.id, user.id, 'LIKE');
expect(state.reactions.likes).toBe(1);
expect(state.score).toBe(1);
\`\`\`

We added tests where bugs actually came from: money arithmetic, permission checks, date boundaries, and the counter-update paths that run inside transactions.

## The metric that matters

Not coverage. **Escaped defects per release**, and **mean time from a broken main to a red pipeline**. Coverage tells you which lines executed. It cannot tell you whether anything was asserted about them.`,
  },
  {
    author: 'yuki',
    title: 'React Native startup time: where the milliseconds actually go',
    tags: ['react-native', 'mobile', 'performance'],
    daysAgo: 8,
    body: `Our app took 3.1 seconds to become interactive on a mid-range Android. It now takes 1.2. Almost none of that came from JavaScript optimisation.

## Measure the right thing

Time-to-interactive, not time-to-first-render. A skeleton that appears in 400ms and cannot be tapped for another 2 seconds is worse than an honest spinner — users tap, nothing happens, and they tap again.

\`\`\`ts
const start = Date.now();
// in the first screen that accepts input:
Analytics.track('tti', { ms: Date.now() - start, device: DeviceInfo.getModel() });
\`\`\`

Segment by device model. Your P50 is a flagship; your users are not.

## Where our 1.9 seconds went

| Cause | Saved |
| --- | --- |
| Bundle parse (unused deps in the root import graph) | 620ms |
| Synchronous \`AsyncStorage\` reads before first render | 410ms |
| Font loading blocking the first paint | 280ms |
| Over-eager image prefetch on the feed | 340ms |
| Actual JS execution | 250ms |

The last row is the one everyone optimises first. It was 13% of the problem.

## The three fixes that mattered

**Move work off the critical path.** Anything that is not needed to render and accept input on the first screen happens after. Analytics init, feature-flag refresh, and the crash reporter's symbol upload all moved to \`InteractionManager.runAfterInteractions\`.

**Stop importing the world.** One \`import { format } from 'date-fns'\` in a util barrel file pulled in the entire library at startup. Barrel files are a startup-time tax you pay for tidy imports.

**Render the native list surface first.** The feed is now a native list that JS populates, rather than a JS list that native draws. The first screenful comes from a cached payload written on the last session's exit.

## What did not help

Hermes was already on. \`enableFabric\` gained us 40ms. Memoising components gained us nothing measurable — the app was not re-rendering, it was not starting.`,
  },
  {
    author: 'ada',
    title: 'Denormalised counters are fine — if you can prove them',
    tags: ['postgresql', 'architecture', 'performance'],
    daysAgo: 16,
    body: `"Never denormalise" is advice for people who have not had to rank a feed. Counting reactions with \`count(*)\` per post per request stops being viable at surprisingly small scale.

## Why the aggregate loses

\`\`\`sql
SELECT p.*, (SELECT count(*) FROM reactions r WHERE r."postId" = p.id) AS likes
FROM posts p ORDER BY likes DESC LIMIT 20;
\`\`\`

You cannot index that ordering. Every request aggregates the entire reactions table, sorts, and returns twenty rows. It is fine with 500 posts and hopeless with 500 000.

Store the count on the row and you get an index on it, and the feed becomes a seek.

## The part people get wrong

Read-modify-write:

\`\`\`ts
const post = await db.post.findUnique({ where: { id } });        // likeCount = 5
await db.post.update({ data: { likeCount: post.likeCount + 1 } }); // writes 6
\`\`\`

Two concurrent likes both read 5 and both write 6. You have lost a vote, silently, and no test that runs sequentially will ever catch it.

The fix is to let the database do the arithmetic:

\`\`\`sql
UPDATE posts SET
  "likeCount" = "likeCount" + 1,
  "score"     = ("likeCount" + 1) - "dislikeCount" + "commentCount" * 2
WHERE id = $1
RETURNING "likeCount", "score";
\`\`\`

Under READ COMMITTED, a concurrent writer blocks on the row lock and then PostgreSQL **re-evaluates the SET expressions against the updated row**. Both increments land. This property is specific to self-referencing expressions in a single statement — the moment you split it into a read and a write, or move the arithmetic into a \`FROM\` subquery, you are back to losing updates.

## Prove it or lose it

Denormalised state drifts. Someone will add a code path that deletes a reaction without touching the counter, and you will not notice for months. So build the proof in from the start:

\`\`\`sql
UPDATE posts p SET "likeCount" =
  (SELECT count(*) FROM reactions r WHERE r."postId" = p.id AND r.type = 'LIKE');
\`\`\`

Make it a command. Run it in CI after the integration suite and assert nothing changed. If the recount is a one-line script, denormalisation is an optimisation. If it does not exist, it is a bug waiting for a quiet week.`,
  },
  {
    author: 'linh',
    title: 'Optimistic UI is a state machine, not a setState',
    tags: ['react', 'frontend', 'ux'],
    daysAgo: 1,
    body: `Optimistic updates look like three lines until you hit the second click.

\`\`\`tsx
// the version in every tutorial
setLikes(likes + 1);
await api.like(postId);
\`\`\`

Click twice quickly and you have two in-flight requests, a count that is off by one, and no way to recover because you never kept the original value.

## What you actually need

Four things, and a library that gives you all four is worth the dependency:

1. **The previous value**, so a failure can roll back to *the state before this specific mutation* — not to whatever the server last said.
2. **Cancellation of in-flight refetches**, or a background refresh will overwrite your optimistic value with stale data.
3. **A single source of truth for the reconciliation**, so the server's authoritative response replaces the guess rather than adding to it.
4. **An idempotent endpoint**, so a retry is harmless.

With TanStack Query the whole thing is:

\`\`\`tsx
useMutation({
  mutationFn: (type) => api.setReaction(postId, type),
  onMutate: async (type) => {
    await queryClient.cancelQueries({ queryKey: ['post', postId] });
    const previous = queryClient.getQueryData(['post', postId]);
    queryClient.setQueryData(['post', postId], (old) => applyReaction(old, type));
    return { previous };                       // rollback context
  },
  onError: (_err, _vars, ctx) =>
    queryClient.setQueryData(['post', postId], ctx.previous),
  onSuccess: (state) =>
    queryClient.setQueryData(['post', postId], (old) => merge(old, state)),
});
\`\`\`

## The API side of the bargain

Make the endpoint **idempotent** and have it **return the authoritative state**:

\`\`\`
PUT    /posts/:id/reaction  { "type": "LIKE" }   → the reaction is LIKE
DELETE /posts/:id/reaction                       → there is no reaction
\`\`\`

A toggle endpoint (\`POST /like\` that flips) cannot be retried safely — a network timeout leaves the client unable to tell whether the flip happened. With a PUT, the client re-sends and converges. The "click again to un-like" gesture is then the *client* choosing the verb, which is where that decision belongs.

Returning the new counts in the mutation response also removes the refetch entirely. One round trip, no flicker.

## When not to be optimistic

If the action is destructive, slow to reverse, or the failure is common, be honest. Optimism is for actions that almost always succeed and are cheap to undo. Nobody wants an optimistically deleted account.`,
  },
  {
    author: 'marco',
    title: 'Structured logging: the five fields that make logs searchable',
    tags: ['observability', 'devops', 'backend'],
    daysAgo: 19,
    body: `Most logging advice is "use structured logs". Nobody says which fields, so people emit JSON with forty keys and still cannot answer "what happened to this user's request".

Five fields. Every line.

\`\`\`json
{
  "level": "info",
  "time": "2026-02-11T09:30:00.000Z",
  "requestId": "01JMV5R4H0Z4W3Q7C2S6N8K1TQ",
  "userId": "b7e1...",
  "route": "POST /api/v1/posts",
  "durationMs": 42,
  "msg": "post created"
}
\`\`\`

## Why these

**\`requestId\`** — the only one that is non-negotiable. Generate it at the edge, accept it from an upstream header if present, return it in the response, and put it in every error message a user sees. "Something went wrong (01JMV5R4…)" turns a support ticket from an archaeology project into one query.

**\`userId\`** — scoped debugging. "Show me everything this account did in the ten minutes before they reported the bug."

**\`route\`** — the *pattern*, not the URL. \`GET /posts/:id\`, not \`GET /posts/4f7c3d0e-…\`. Otherwise every request is its own unique string and aggregation is impossible.

**\`durationMs\`** — you get latency percentiles for free, without a separate metrics pipeline.

**\`level\`** — used honestly. \`error\` means a human should look. If your \`error\` volume is such that nobody looks, you have no error level.

## Redact at the logger, not at the call site

\`\`\`ts
redact: {
  paths: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password'],
  remove: true,
}
\`\`\`

Relying on every developer to remember not to log the request body is a plan that fails exactly once, in production, with a password in it.

## The test

Pick a request from yesterday. Can you reconstruct what it did from logs alone, in under a minute, without adding new logging? If not, the fields are wrong.`,
  },
  {
    author: 'priya',
    title: 'Feature stores solved a bug I did not know I had',
    tags: ['machine-learning', 'data-engineering', 'architecture'],
    daysAgo: 22,
    body: `Training/serving skew is the bug where your model performs beautifully offline and mediocrely in production, and every investigation concludes "the data must have drifted".

Sometimes it has. More often the two code paths that compute your features simply do not agree.

## How it happens

Training reads from the warehouse:

\`\`\`sql
SELECT user_id, count(*) AS orders_30d
FROM orders WHERE created_at > now() - interval '30 days'
GROUP BY 1;
\`\`\`

Serving reads from the application database:

\`\`\`ts
const orders30d = await db.order.count({
  where: { userId, createdAt: { gte: subDays(new Date(), 30) } },
});
\`\`\`

These look identical. They are not:

- The warehouse includes cancelled orders; the app filters them at the query layer somewhere else.
- \`now()\` is UTC; \`new Date()\` is the server's zone.
- The warehouse is 4 hours stale, so "30 days" means a different window.

Each difference is small. Together they moved our precision by 9 points.

## What fixed it

One definition, two read paths:

\`\`\`python
@feature(entity="user", ttl="1h")
def orders_30d(ctx):
    return ctx.count("orders", window="30d", where="status != 'cancelled'")
\`\`\`

Offline it materialises into training data with **point-in-time correctness** — the value as it was at the moment of the label, not as it is now. That second part is the one people miss: joining today's feature values onto last month's labels leaks the future into training and produces a model that looks brilliant and is useless.

## If a feature store is too much

You do not need Feast to get most of this. You need:

- one function per feature, in one repository, imported by both paths;
- a timestamp column on every feature row, and joins that respect it;
- a nightly job that scores a sample through both paths and alerts when they disagree by more than epsilon.

That last one is fifty lines and would have caught our bug in a day instead of a quarter.`,
  },
  {
    author: 'tomas',
    title: 'Postgres full-text search got us surprisingly far',
    tags: ['postgresql', 'search', 'architecture'],
    daysAgo: 12,
    body: `We were about to add Elasticsearch. Then we spent an afternoon on \`tsvector\` and never went back.

## The whole implementation

\`\`\`sql
ALTER TABLE posts ADD COLUMN search_vector tsvector;

CREATE FUNCTION posts_search_refresh() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', coalesce(NEW.title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(NEW.body,  '')), 'B');
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER posts_search_trigger
  BEFORE INSERT OR UPDATE OF title, body ON posts
  FOR EACH ROW EXECUTE FUNCTION posts_search_refresh();

CREATE INDEX posts_search_idx ON posts USING GIN (search_vector);
\`\`\`

Querying:

\`\`\`sql
SELECT id, ts_rank_cd(search_vector, q) AS rank
FROM posts, websearch_to_tsquery('english', $1) q
WHERE search_vector @@ q
ORDER BY rank DESC
LIMIT 20;
\`\`\`

## The details that matter

**\`websearch_to_tsquery\`, not \`to_tsquery\`.** It accepts what users actually type — quoted phrases, \`or\`, \`-excluded\` — and does not throw a syntax error on an unbalanced quote. \`to_tsquery\` will 500 your search endpoint the first time somebody types an apostrophe.

**\`setweight\` earns its keep.** A term in the title should outrank the same term buried in paragraph nine. Without weights, \`ts_rank\` mostly measures document length.

**\`ts_rank_cd\` over \`ts_rank\`.** Cover density considers how close the matched terms are to each other, which is a decent proxy for relevance in prose.

**A trigger, not a generated column.** Generated columns cannot call the non-immutable \`to_tsvector(regconfig, text)\` overload in every version, and a trigger keeps schema-migration tools that do not model generated columns happy.

## Where it stops

Be honest about the ceiling:

- No typo tolerance. "postgersql" returns nothing. \`pg_trgm\` gets you fuzzy matching but it is a separate index and a separate query.
- English stemming only, unless you maintain per-language configs.
- Ranking is lexical. No semantic similarity, no "people who searched this also clicked that".
- Faceting and aggregations over large result sets get slow.

If you need those, you need a search engine. If you need "find the post about keyset pagination", you need forty lines of SQL and an afternoon.`,
  },
  {
    author: 'noor',
    title: 'The dependency audit that found nothing, and why that was the finding',
    tags: ['security', 'supply-chain', 'engineering'],
    daysAgo: 26,
    body: `I audited a client's 1 400 npm dependencies. Zero critical CVEs. The report I wrote was still four pages long.

## Vulnerability counts measure the wrong thing

A CVE is a *known* problem in a package someone bothered to report. It says nothing about:

- how many packages can execute code at install time,
- how many are maintained by a single person with no 2FA,
- how many were published in the last 90 days by a new maintainer,
- what your lockfile would install if a registry mirror lied to you.

The client's dependency tree had 312 packages with install scripts and 47 with a single maintainer. No CVEs. Far more exposure than a tree with three medium CVEs and no install scripts.

## What I look at instead

**Install scripts.** \`npm ci --ignore-scripts\` and see what breaks. Usually less than you fear. Allow-list the handful that genuinely need to compile something.

**Maintainer concentration.** For your top 50 transitive dependencies, how many people could push a malicious version tomorrow? That number is your real attack surface.

**Lockfile integrity.** Are hashes pinned? Is the lockfile actually enforced in CI, or does the pipeline run \`npm install\` and quietly resolve something new?

**Time-to-patch.** Not "do you have vulnerabilities" but "how long from advisory to deployed". A team that patches in two days with ten open advisories is safer than one that patches in six months with zero.

## The cheapest three controls

1. \`npm ci\`, never \`npm install\`, in every pipeline.
2. Pin your package manager version in \`packageManager\`, and pin your base images by digest.
3. A cooldown: do not auto-merge a dependency published in the last 72 hours. Most malicious packages are caught within days, and this single rule would have stopped a majority of the npm supply-chain incidents of the last five years.

None of these show up in a vulnerability count. All of them matter more.`,
  },
  {
    author: 'sam',
    title: 'A tour of what `Arc<Mutex<T>>` actually costs',
    tags: ['rust', 'concurrency', 'performance'],
    daysAgo: 30,
    body: `New Rust programmers reach for \`Arc<Mutex<T>>\` because the compiler stops complaining. It is a real tool with a real price. Here is the price.

## What you are paying for

\`\`\`rust
let shared = Arc::new(Mutex::new(Vec::<u64>::new()));
\`\`\`

- **\`Arc\`**: an atomic refcount increment on every clone, decrement on every drop. Contended atomics on many cores are not free — they bounce a cache line between them.
- **\`Mutex\`**: uncontended, roughly 20ns. Contended, you are into futex syscalls and scheduler latency — microseconds, not nanoseconds.
- **Serialisation**: the actual cost. Every thread that touches the data does so one at a time. Sixteen cores, one critical section, one core's worth of throughput.

## Measure the critical section, not the lock

The lock is rarely the problem. Holding it is.

\`\`\`rust
// bad: I/O inside the critical section
let mut cache = shared.lock().unwrap();
let value = fetch_from_network(key).await;   // holds the lock for 40ms
cache.insert(key, value);

// better: compute outside, lock only to mutate
let value = fetch_from_network(key).await;
shared.lock().unwrap().insert(key, value);
\`\`\`

The second version holds the lock for nanoseconds. Same primitive, two orders of magnitude difference.

## The alternatives, honestly

| Instead of | When |
| --- | --- |
| \`RwLock\` | Reads vastly outnumber writes — and measure, writer starvation is real |
| \`DashMap\` | Sharded map, high-concurrency key/value access |
| \`mpsc\` channel | One owner thread; others send messages. Often the simplest correct design |
| \`AtomicU64\` | The state genuinely is one number |
| \`Arc<T>\` alone | The data is immutable after construction — no lock needed at all |

That last row is the one people skip. A lot of \`Arc<Mutex<T>>\` is protecting data that is never mutated after startup. Build it, freeze it, share it.

## When it is right

Shared mutable state, modest contention, and a critical section measured in nanoseconds. That describes a lot of real code. \`Arc<Mutex<T>>\` is not a code smell — it is a default that deserves a second look once a profiler says so.`,
  },
  {
    author: 'grace',
    title: 'dbt tests are not tests until they can fail the build',
    tags: ['dbt', 'data-engineering', 'testing'],
    daysAgo: 21,
    body: `Every dbt project I have inherited has tests. Most of them have never failed a deploy, because \`dbt test\` runs after \`dbt run\`, on a schedule, and the result goes to a Slack channel nobody reads.

## The order is the whole problem

\`\`\`
dbt run    → new tables replace old ones
dbt test   → discovers the new tables are wrong
(everyone is already querying them)
\`\`\`

By the time the test fails, the bad data is in production. The test is a smoke alarm that goes off after the house burns down.

## Build into a staging schema, then swap

\`\`\`bash
dbt run   --target ci --vars '{"schema_suffix": "_ci"}'
dbt test  --target ci --vars '{"schema_suffix": "_ci"}'
# only if both succeed:
dbt run-operation swap_schemas --args '{from: analytics_ci, to: analytics}'
\`\`\`

Now a failing test blocks the swap. This is the single highest-value change you can make to a dbt project, and it takes an afternoon.

## The four tests that catch real bugs

Generic tests (\`unique\`, \`not_null\`) catch schema mistakes. These catch *logic* mistakes:

**Row count deltas.** Alert when today's model has 40% fewer rows than yesterday. Almost every silent pipeline failure shows up here first.

**Reconciliation against source.** \`sum(amount)\` in the mart must equal \`sum(amount)\` in the source for the same window. If it does not, a join is dropping or duplicating rows.

**Referential integrity across models.** Every \`order.customer_id\` exists in \`dim_customers\`. Warehouses do not have foreign keys, so nothing else enforces this.

**Freshness on sources, not just models.** A perfectly-built model over three-day-old data is worse than a broken one, because nobody notices.

## The uncomfortable part

Turn on \`--warn-error\` and your build will go red for a week. That is not the tooling being annoying; that is a week of accumulated data quality issues becoming visible. Fix them or delete the tests — a test you have decided to ignore is worse than no test, because it teaches everyone that red is normal.`,
  },
  {
    author: 'eli',
    title: 'Docker layer caching: the four-line change that halved our builds',
    tags: ['docker', 'ci-cd', 'performance'],
    daysAgo: 17,
    body: `Our image build was 6 minutes. It is now 90 seconds on a cache hit. The change is four lines and it is the same four lines in almost every Dockerfile I have ever reviewed.

## The problem

\`\`\`dockerfile
FROM node:24-alpine
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build
\`\`\`

\`COPY . .\` invalidates the cache on **any** file change. Change a README, reinstall every dependency.

## The fix

\`\`\`dockerfile
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=deps /app/node_modules ./node_modules
USER node
CMD ["node", "dist/main.js"]
\`\`\`

Copy the lockfile alone, install, *then* copy the source. Dependencies only reinstall when the lockfile changes — which is what you meant all along.

## The other wins

**Multi-stage keeps the toolchain out of the final image.** Our runtime image went from 1.2GB to 180MB. Smaller images pull faster on every deploy and on every cold node.

**\`.dockerignore\` is not optional.** Without it, \`node_modules\`, \`.git\` and your \`.next\` cache are sent to the daemon as build context on every build. We were shipping 400MB of context to produce a 180MB image.

\`\`\`
node_modules
.git
.next
dist
coverage
**/.env*
\`\`\`

That last line is a security control, not a performance one.

**Run as a non-root user.** One line, and it turns a container escape from "root on the host namespace" into a much less interesting afternoon.

## Verify it

\`\`\`bash
docker build --progress=plain . 2>&1 | grep CACHED
\`\`\`

If the install layer is not \`CACHED\` on a source-only change, the ordering is still wrong.`,
  },
  {
    author: 'yuki',
    title: 'Designing an API for a client you do not control',
    tags: ['api-design', 'mobile', 'architecture'],
    daysAgo: 24,
    body: `Web clients update when you deploy. Mobile clients update when the user feels like it. Six months after a release, a meaningful share of your users are still on it. That single fact should change how you design your API.

## Never remove, only add

\`\`\`jsonc
// v1
{ "name": "Ada Okonkwo" }

// adding is safe
{ "name": "Ada Okonkwo", "firstName": "Ada", "lastName": "Okonkwo" }

// this is an outage for every client that has not updated
{ "firstName": "Ada", "lastName": "Okonkwo" }
\`\`\`

Old clients ignore fields they do not know. They crash on fields that disappear.

## Enums are a compatibility hazard

Add \`ARCHIVED\` to a status enum and every client with an exhaustive \`switch\` and no default case breaks. Two defences: ship clients that treat unknown enum values as a known fallback, and put the human-readable label in the payload so the client does not need the enum to render something reasonable.

\`\`\`jsonc
{ "status": "ARCHIVED", "statusLabel": "Archived" }
\`\`\`

## Let the server decide what the client shows

The most useful thing I have shipped for old clients is a server-driven empty state:

\`\`\`jsonc
{
  "data": [],
  "meta": {
    "emptyState": {
      "title": "No posts yet",
      "body": "Follow a few developers to fill this up.",
      "action": { "label": "Browse developers", "deeplink": "devlink://developers" }
    }
  }
}
\`\`\`

Now copy changes, new empty states and new calls to action ship without an app release. Do not overdo it — server-driven UI is a slope — but strings and destinations are worth it.

## Version the contract, not the URL

\`/v1/\` and \`/v2/\` sound tidy and become two codebases. Prefer additive evolution, and when you genuinely must break something, gate it per-field on a client version header and delete the branch once the old version's usage drops below your threshold. You need that telemetry anyway, and "what percentage of active users is on a version older than X" is the number that decides every one of these arguments.

## The rule that survives everything

Design the payload so that a client which understands **only** the fields that existed on launch day still renders something correct. If that is true, you can evolve forever.`,
  },
];
