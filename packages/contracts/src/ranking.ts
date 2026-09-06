/**
 * ─────────────────────────────────────────────────────────────────────────────
 * DevLink ranking
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Two numbers are stored on every post and kept in sync inside the same
 * transaction that changes a reaction or a comment, so ranking is a plain
 * indexed `ORDER BY` at read time (no aggregation, no N+1, keyset-pageable).
 *
 *   1. `score`    — the brief's formula, unchanged:
 *
 *          score = (likes - dislikes) + (commentCount * COMMENT_WEIGHT)
 *
 *      A comment is a stronger signal of a useful post than a like, hence
 *      COMMENT_WEIGHT = 2. This drives the "Top" feed, tie-broken by newest
 *      first, and is what the UI shows as the post's score.
 *
 *   2. `hotScore` — `score` with a *time* term, so that a great post from
 *      today can out-rank a great post from last year. This drives the default
 *      "Hot" feed:
 *
 *          hotScore = sign(score) * log10(max(|score|, 1))
 *                   + (createdAtSeconds - EPOCH_SECONDS) / GRAVITY_SECONDS
 *
 *      • The logarithm makes the first handful of votes matter far more than
 *        the hundredth, so a fresh post is not buried by an old one that has
 *        accumulated hundreds of votes.
 *      • The linear time term acts as a constant "head start" for newer posts:
 *        with GRAVITY_SECONDS = 45_000 (12.5 h) a post needs roughly one extra
 *        order of magnitude of score to out-rank a post published half a day
 *        later.
 *      • Because time enters additively and is fixed at creation, `hotScore`
 *        only changes when the post's score changes. It never needs a
 *        background re-computation job, and it stays valid as a keyset
 *        pagination key.
 *
 *      This is the Reddit "hot" formulation, adapted to DevLink's score.
 *
 * The same functions are used by the API, the seed script and the unit tests,
 * so the documented formula and the shipped behaviour cannot drift apart.
 */

/** Weight applied to the comment count in `score`. */
export const COMMENT_WEIGHT = 2;

/** 2024-01-01T00:00:00Z — keeps `hotScore` in a small, readable range. */
export const RANKING_EPOCH_SECONDS = 1_704_067_200;

/** Seconds of "head start" worth one order of magnitude of score. */
export const RANKING_GRAVITY_SECONDS = 45_000;

export interface RankingInput {
  likeCount: number;
  dislikeCount: number;
  commentCount: number;
}

/** `(likes - dislikes) + commentCount * COMMENT_WEIGHT` */
export function calculateScore({ likeCount, dislikeCount, commentCount }: RankingInput): number {
  return likeCount - dislikeCount + commentCount * COMMENT_WEIGHT;
}

/** Time-decayed ranking value used by the default "Hot" feed. */
export function calculateHotScore(input: RankingInput, createdAt: Date | string | number): number {
  const score = calculateScore(input);
  const seconds = new Date(createdAt).getTime() / 1000;
  const order = Math.log10(Math.max(Math.abs(score), 1));
  const sign = Math.sign(score);
  const age = (seconds - RANKING_EPOCH_SECONDS) / RANKING_GRAVITY_SECONDS;
  // 7 decimals is well inside float8 precision and keeps cursors short.
  return Number((sign * order + age).toFixed(7));
}

export const POST_SORTS = ['hot', 'top', 'new', 'discussed'] as const;
export type PostSort = (typeof POST_SORTS)[number];

export const POST_SORT_DESCRIPTIONS: Record<PostSort, string> = {
  hot: 'Score blended with recency (default) — log10(score) + time bonus',
  top: 'Highest score first, newest first on ties',
  new: 'Most recently published first',
  discussed: 'Most commented first, then score',
};

export const COMMENT_SORTS = ['best', 'new', 'old'] as const;
export type CommentSort = (typeof COMMENT_SORTS)[number];
