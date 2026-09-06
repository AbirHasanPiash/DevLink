/**
 * Comment threads for the seed, keyed by the index of the post in POSTS.
 * `replies` nest arbitrarily deep (the API caps writes at 5 levels).
 */
export interface SeedComment {
  author: string;
  body: string;
  /** Hours after the post was published. */
  hoursAfter: number;
  replies?: SeedComment[];
}

export const COMMENT_THREADS: Record<number, SeedComment[]> = {
  0: [
    {
      author: 'grace',
      hoursAfter: 3,
      body: 'The tiebreaker point deserves more attention than it usually gets. We shipped keyset pagination without one and spent two weeks chasing "duplicate rows" reports that were really just two posts with identical scores swapping places between requests.',
      replies: [
        {
          author: 'ada',
          hoursAfter: 4,
          body: 'Exactly this. Any column that is not unique is not a sort key, it is half a sort key. Appending the primary key costs nothing and makes the ordering total.',
          replies: [
            {
              author: 'grace',
              hoursAfter: 5,
              body: 'And it composes with the index for free as long as you put it last, in the same direction.',
            },
          ],
        },
      ],
    },
    {
      author: 'tomas',
      hoursAfter: 8,
      body: 'How do you handle the "jump to a specific post" case? We had a support flow that linked to page 14 of an admin list and keyset broke it.',
      replies: [
        {
          author: 'ada',
          hoursAfter: 9,
          body: 'We kept offset for the admin table and used keyset only for the public feed. They are genuinely different products with different requirements — trying to use one pagination strategy everywhere is what makes people pick the wrong one.',
        },
      ],
    },
    {
      author: 'sam',
      hoursAfter: 20,
      body: 'Worth adding: `WHERE (a, b) < ($1, $2)` row comparison is standard SQL and does the right thing, but a lot of ORMs will not generate it and you end up with the expanded OR form. Check the query your ORM actually emits — the expanded version can still use the index, but only if the OR branches are written in the right order.',
    },
  ],
  1: [
    {
      author: 'noor',
      hoursAfter: 2,
      body: 'The `aria-label` example is the one I flag most in reviews. People treat it as an annotation when it is a replacement. If the visible text is already good, adding aria-label almost always makes it worse.',
      replies: [
        {
          author: 'linh',
          hoursAfter: 3,
          body: 'The heuristic I give teams: if you can read the button out loud and it makes sense, do not add anything. If it does not, fix the visible text first and only reach for aria-label when the design genuinely cannot carry the words.',
        },
      ],
    },
    {
      author: 'yuki',
      hoursAfter: 11,
      body: 'The focus-restore cleanup is such a common miss. In React 18 with StrictMode double-invoking effects it also bites you the other way — you can end up restoring focus to an element that was captured during the discarded first run.',
      replies: [
        {
          author: 'linh',
          hoursAfter: 12,
          body: 'Good catch. Capturing `document.activeElement` in the same effect that sets focus is the safe pattern, which is what the snippet does, but it is worth being explicit about why.',
        },
      ],
    },
    {
      author: 'priya',
      hoursAfter: 30,
      body: 'Unplugging the mouse is genuinely the best advice here. We made it a rule that every design review is done keyboard-only for the first five minutes.',
    },
  ],
  2: [
    {
      author: 'eli',
      hoursAfter: 5,
      body: 'The "one FTE, permanently" number matches my experience almost exactly. The part people underestimate is not setup, it is the quarterly upgrade treadmill. Nobody budgets for that.',
      replies: [
        {
          author: 'marco',
          hoursAfter: 6,
          body: 'And the upgrades are only boring if you have kept up. Skip two versions and you are reading migration notes for deprecated APIs across every controller you installed.',
        },
      ],
    },
    {
      author: 'tomas',
      hoursAfter: 14,
      body: 'Counterpoint, gently: managed Kubernetes has narrowed the gap a lot. We run on GKE Autopilot with about two hours a month of attention. The twelve-factor advice still stands though — that is what made it a two-day migration.',
      replies: [
        {
          author: 'marco',
          hoursAfter: 16,
          body: 'Fair, and I should have separated "Kubernetes" from "self-managed Kubernetes". Autopilot and Fargate move a real chunk of the cost onto the provider. The decision framework does not change much though — if you have four services you still do not need it.',
        },
      ],
    },
    {
      author: 'ada',
      hoursAfter: 40,
      body: 'The stateless-processes point is doing a lot of quiet work in this post. Most "we cannot move to containers" stories I have seen were really "we have a session directory on a local disk".',
    },
  ],
  3: [
    {
      author: 'ada',
      hoursAfter: 6,
      body: 'The root-split observation is the thing I would put in bold. It is the only operation that changes the height of the tree, and it is genuinely awkward to express recursively. Preemptive splitting on the way down avoids it entirely, at the cost of some unnecessary splits.',
      replies: [
        {
          author: 'sam',
          hoursAfter: 7,
          body: 'I went back and forth on preemptive splitting. It makes insert a single downward pass with no backtracking, which is much easier to reason about under concurrency. The wasted splits turned out to be negligible in practice.',
        },
      ],
    },
    {
      author: 'grace',
      hoursAfter: 26,
      body: 'Property tests over unit tests for data structures is exactly right. Generate a random operation sequence, apply it to your tree and to a `BTreeMap`, assert they agree. Eleven bugs sounds about right for a first implementation.',
    },
  ],
  4: [
    {
      author: 'linh',
      hoursAfter: 4,
      body: "The latency budget being the human's rather than the service's reframed something for me. We spent a quarter getting an endpoint from 300ms to 120ms when the actual problem was that the reviewer needed three more clicks after it loaded.",
    },
    {
      author: 'noor',
      hoursAfter: 9,
      body: 'The undo point is underrated and applies well beyond ML. Any high-stakes irreversible action makes people hedge, and hedging shows up in your metrics as a model problem.',
      replies: [
        {
          author: 'priya',
          hoursAfter: 10,
          body: 'It also gives you labelled data for free. Every reversal is a human telling you the model was wrong, timestamped and attributed.',
        },
      ],
    },
  ],
  5: [
    {
      author: 'ada',
      hoursAfter: 2,
      body: 'The grace-window point is the one that is missing from literally every tutorial. We shipped strict reuse detection, and our support queue filled with "randomly logged out" reports from people with two tabs open.',
      replies: [
        {
          author: 'noor',
          hoursAfter: 3,
          body: 'It is a genuinely uncomfortable trade-off to write down, which I suspect is why nobody does. You are choosing a window where a stolen token still works. Twenty seconds is small enough that the attacker needs to be watching in real time, and large enough to cover every legitimate race I have measured.',
          replies: [
            {
              author: 'tomas',
              hoursAfter: 5,
              body: 'Do you log the graced reuses? Feels like a metric worth watching — a spike would be a genuine signal.',
              replies: [
                {
                  author: 'noor',
                  hoursAfter: 6,
                  body: 'Yes, at debug level with the user id. Under normal conditions it is a handful a day. A spike on one account is worth an alert.',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      author: 'linh',
      hoursAfter: 18,
      body: 'The storage table should be printed and stuck to a wall. I have lost count of the tutorials that put a JWT in localStorage and then add a paragraph about how JWTs are "stateless and secure".',
    },
    {
      author: 'eli',
      hoursAfter: 33,
      body: 'The `alg: none` one still shows up in 2026, mostly through old library versions pinned in a Dockerfile nobody has rebuilt. Another argument for pinning base images by digest and actually rebuilding them.',
    },
  ],
  6: [
    {
      author: 'grace',
      hoursAfter: 7,
      body: '"Find two people outside the company who will read your pull requests" is the best line here. The technical advice is good but that one is the thing that actually compounds.',
    },
    {
      author: 'marco',
      hoursAfter: 15,
      body: 'The PricingStrategyFactory example made me wince in recognition. I have written that class. It was called `NotificationChannelResolver` and it had one implementation for two years.',
      replies: [
        {
          author: 'tomas',
          hoursAfter: 17,
          body: 'The tell is when you cannot name the second implementation. If you can only describe it as "some other one later", you do not have a requirement, you have a feeling.',
        },
      ],
    },
    {
      author: 'yuki',
      hoursAfter: 44,
      body: 'Real-shaped staging data is such an underrated one. Half our production bugs were unicode names, four-byte emoji in a `utf8` column, and PDFs larger than anyone tested with.',
    },
  ],
  7: [
    {
      author: 'ada',
      hoursAfter: 4,
      body: 'Sorting `pg_stat_statements` by total time rather than mean is the single most useful debugging habit in this post. The 40ms query running two million times is almost always the real bill.',
      replies: [
        {
          author: 'grace',
          hoursAfter: 5,
          body: 'And it is usually an N+1 that looks perfectly innocent in the ORM code that produced it.',
        },
      ],
    },
    {
      author: 'sam',
      hoursAfter: 12,
      body: 'The half-open range for the timestamp is worth its own post. `>= start AND < end` is correct across DST, leap seconds and microsecond precision. `BETWEEN` on timestamps is a bug generator.',
    },
    {
      author: 'eli',
      hoursAfter: 29,
      body: '84 minutes of nightly compute saved by one generated column is a fantastic ratio. Did the write path notice?',
      replies: [
        {
          author: 'grace',
          hoursAfter: 31,
          body: 'Not measurably. Merchants are written maybe a hundred times a day; the generated column costs a `lower(trim())` per write. We were trading a per-comparison cost for a per-write cost and there are about eight orders of magnitude between them.',
        },
      ],
    },
  ],
  8: [
    {
      author: 'linh',
      hoursAfter: 3,
      body: 'The snapshot-test paragraph is going straight into our onboarding docs. A snapshot asserts "nothing changed", which is the opposite of what you want during a refactor.',
    },
    {
      author: 'priya',
      hoursAfter: 10,
      body: 'The flaky-test framing — that it costs time *and* hides real failures — is the argument that finally worked on my team. Framing it as a quality issue rather than a speed issue changed the conversation.',
      replies: [
        {
          author: 'eli',
          hoursAfter: 11,
          body: 'We put a quarantine on it: any test above 2% flake rate gets automatically moved to a non-blocking suite with a two-week timer. Fix it or it gets deleted. Nobody argues with a robot.',
        },
      ],
    },
    {
      author: 'noor',
      hoursAfter: 27,
      body: 'I would add permission checks to the "where bugs actually come from" list, which you did — good. In my review work, authorisation is comfortably the most common serious defect and the least tested.',
    },
  ],
  9: [
    {
      author: 'linh',
      hoursAfter: 6,
      body: 'Barrel files being a startup-time tax is not talked about enough on the web either. Next.js has `optimizePackageImports` for exactly this, and it is worth checking whether your dependency is covered.',
    },
    {
      author: 'marco',
      hoursAfter: 21,
      body: 'The table showing actual JS execution as 13% of the problem is the most useful thing here. Everyone optimises the part they can see in a profiler flame graph.',
    },
  ],
  10: [
    {
      author: 'sam',
      hoursAfter: 5,
      body: 'The EvalPlanQual behaviour is genuinely surprising the first time you read about it, and it is the thing that makes `SET x = x + 1` safe where the read-then-write version is not. Worth linking the Postgres docs on concurrency control.',
      replies: [
        {
          author: 'ada',
          hoursAfter: 6,
          body: 'It is also why moving the arithmetic into a `FROM (SELECT ...)` subquery silently breaks it — the subquery is evaluated against the original snapshot, not the re-fetched row. That one took me an afternoon and a lot of `pg_sleep`.',
        },
      ],
    },
    {
      author: 'grace',
      hoursAfter: 16,
      body: '"If the recount is a one-line script, denormalisation is an optimisation. If it does not exist, it is a bug waiting for a quiet week." Stealing this.',
    },
    {
      author: 'tomas',
      hoursAfter: 34,
      body: 'Do you run the recount in CI or in production? We do it nightly in production and alert on any non-zero diff, which has caught two real bugs.',
      replies: [
        {
          author: 'ada',
          hoursAfter: 36,
          body: 'Both. In CI after the integration suite as a correctness assertion, and nightly in production as a safety net. The CI one is the more valuable of the two because it fails on the pull request that introduced the bug.',
        },
      ],
    },
  ],
  11: [
    {
      author: 'ada',
      hoursAfter: 2,
      body: 'The point about a toggle endpoint being unretryable is the part that most optimistic-UI posts miss entirely. Idempotency is not a nice-to-have when the client is allowed to guess.',
      replies: [
        {
          author: 'linh',
          hoursAfter: 3,
          body: 'It also makes the client code dramatically simpler. Once the endpoint is idempotent, "retry on failure" is a one-liner instead of a state machine.',
        },
      ],
    },
    {
      author: 'yuki',
      hoursAfter: 9,
      body: 'Returning the authoritative state from the mutation is the detail I would emphasise more. It removes the refetch, which removes the flicker, which is the whole reason you went optimistic in the first place.',
    },
    {
      author: 'priya',
      hoursAfter: 22,
      body: '"Nobody wants an optimistically deleted account" made me laugh and is a genuinely good line for deciding when not to do this.',
    },
  ],
  12: [
    {
      author: 'eli',
      hoursAfter: 8,
      body: 'Route as a pattern rather than a URL is the one that makes or breaks log aggregation, and it is trivially easy to get wrong when you build the log line by hand at the call site.',
    },
    {
      author: 'noor',
      hoursAfter: 19,
      body: 'Redacting at the logger rather than the call site is a security control, not a convenience. "Remember not to log the body" is not a control; it is a hope.',
    },
  ],
  13: [
    {
      author: 'grace',
      hoursAfter: 13,
      body: "Point-in-time correctness is the thing that separates a feature store from a cache with good PR. Joining today's values onto last month's labels is future leakage and it will make your offline metrics beautiful.",
      replies: [
        {
          author: 'priya',
          hoursAfter: 15,
          body: 'And the resulting model looks great right up until it meets production, at which point everyone blames drift.',
        },
      ],
    },
  ],
  14: [
    {
      author: 'ada',
      hoursAfter: 5,
      body: '`websearch_to_tsquery` over `to_tsquery` is the tip that saves you a production incident. The first apostrophe a user types will 500 the naive version.',
    },
    {
      author: 'sam',
      hoursAfter: 20,
      body: 'The honest "where it stops" section is what makes this post trustworthy. Most "you do not need Elasticsearch" posts skip the part where you actually do.',
      replies: [
        {
          author: 'tomas',
          hoursAfter: 23,
          body: 'We are still on the Postgres side of that line two years later, but I fully expect to cross it. The nice part is that the migration is additive — the tsvector column keeps working while you dual-write.',
        },
      ],
    },
  ],
  15: [
    {
      author: 'eli',
      hoursAfter: 11,
      body: 'The 72-hour cooldown is the highest value-per-line-of-config control on this list and almost nobody has it turned on.',
    },
    {
      author: 'marco',
      hoursAfter: 25,
      body: 'Maintainer concentration as the real attack-surface metric is a reframing I had not seen before. Do you have tooling for it or is it manual?',
      replies: [
        {
          author: 'noor',
          hoursAfter: 27,
          body: 'Mostly a script against the registry API for the top N by depth. It is crude but the number is directionally right, and directionally right is enough to change a conversation.',
        },
      ],
    },
  ],
  16: [
    {
      author: 'marco',
      hoursAfter: 14,
      body: 'The `Arc<T>` alone row is the one I point people at. An enormous amount of shared state is immutable after construction and does not need a lock at all.',
    },
  ],
  17: [
    {
      author: 'ada',
      hoursAfter: 9,
      body: 'Building into a staging schema and swapping is the same trick as a blue/green deploy, and it is equally under-used in the data world. A failed test that does not block anything is documentation, not a test.',
    },
    {
      author: 'priya',
      hoursAfter: 18,
      body: 'Freshness on sources rather than models is the one I keep re-learning. A perfectly green build over stale data is the most dangerous state a pipeline can be in.',
    },
  ],
  18: [
    {
      author: 'marco',
      hoursAfter: 4,
      body: 'The `.dockerignore` line about `.env` is the security control hiding in a performance post. I have found production credentials baked into image layers more than once.',
    },
    {
      author: 'tomas',
      hoursAfter: 16,
      body: '1.2GB to 180MB is a big win that also shows up in cold-start time on every autoscaled node. Worth mentioning that the pull is often the slowest part of a scale-up event.',
    },
  ],
  19: [
    {
      author: 'linh',
      hoursAfter: 7,
      body: 'The `statusLabel` alongside the enum is such a small change with such a large payoff. Old clients render something sensible instead of falling through to an empty string.',
    },
    {
      author: 'noor',
      hoursAfter: 26,
      body: 'The versioning advice is right and unpopular. `/v2/` feels like control and is really just two codebases with one team.',
    },
  ],
};
