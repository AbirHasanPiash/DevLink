import { Injectable } from '@nestjs/common';
import { COMMENT_WEIGHT, RANKING_EPOCH_SECONDS, RANKING_GRAVITY_SECONDS } from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { Prisma } from '../generated/prisma/client';
import type { PrismaTransaction } from '../prisma/prisma.service';

export interface PostCounters {
  likeCount: number;
  dislikeCount: number;
  commentCount: number;
  score: number;
  hotScore: number;
  authorId: string;
}

export interface CommentCounters {
  likeCount: number;
  dislikeCount: number;
  score: number;
}

export interface CounterDelta {
  like?: number;
  dislike?: number;
  comment?: number;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * The one place denormalised counters and ranking values are written.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Each method is a *single* SQL statement that reads and writes the row it
 * updates. That matters: in PostgreSQL's READ COMMITTED isolation a plain
 * `UPDATE … SET c = c + 1` re-evaluates its SET expressions against the latest
 * committed row after waiting for a concurrent writer's lock, so two
 * simultaneous likes can never lose an increment. Splitting it into
 * "read, compute in JavaScript, write" would silently drop votes under load.
 *
 * `score` and `hotScore` are derived in the same statement from the *new*
 * counts, so a row can never be observed with counters and ranking out of step.
 * The formulas mirror `@devlink/contracts/ranking` exactly — the unit tests
 * assert the SQL and the TypeScript agree.
 */
@Injectable()
export class CountersService {
  /**
   * Applies reaction/comment deltas to a post and returns the new values.
   * Also moves the author's reputation by the same score delta.
   */
  async applyPostDelta(
    tx: PrismaTransaction,
    postId: string,
    delta: CounterDelta,
  ): Promise<PostCounters> {
    const like = delta.like ?? 0;
    const dislike = delta.dislike ?? 0;
    const comment = delta.comment ?? 0;

    // The new score, expressed once and reused inside the hotScore formula.
    const newScore = Prisma.sql`(
      ("likeCount" + ${like}::int) - ("dislikeCount" + ${dislike}::int)
      + ("commentCount" + ${comment}::int) * ${COMMENT_WEIGHT}::int
    )`;

    const rows = await tx.$queryRaw<PostCounters[]>`
      UPDATE "posts" SET
        "likeCount"    = "likeCount" + ${like}::int,
        "dislikeCount" = "dislikeCount" + ${dislike}::int,
        "commentCount" = "commentCount" + ${comment}::int,
        "score"        = ${newScore},
        "hotScore"     = (
            sign(${newScore}) * log(greatest(abs(${newScore}), 1)::numeric)
            + (extract(epoch from "createdAt") - ${RANKING_EPOCH_SECONDS}::numeric)
              / ${RANKING_GRAVITY_SECONDS}::numeric
          )::double precision
      WHERE "id" = ${postId}::uuid
      RETURNING "likeCount", "dislikeCount", "commentCount", "score", "hotScore", "authorId"
    `;

    const counters = rows[0];
    if (!counters) throw ApiException.notFound('Post');

    const scoreDelta = like - dislike + comment * COMMENT_WEIGHT;
    if (scoreDelta !== 0) {
      await tx.$executeRaw`
        UPDATE "users" SET "reputation" = "reputation" + ${scoreDelta}::int
        WHERE "id" = ${counters.authorId}::uuid
      `;
    }

    return counters;
  }

  /** A comment's score is simply likes − dislikes; comments have no sub-comments. */
  async applyCommentReactionDelta(
    tx: PrismaTransaction,
    commentId: string,
    delta: Pick<CounterDelta, 'like' | 'dislike'>,
  ): Promise<CommentCounters> {
    const like = delta.like ?? 0;
    const dislike = delta.dislike ?? 0;

    const rows = await tx.$queryRaw<CommentCounters[]>`
      UPDATE "comments" SET
        "likeCount"    = "likeCount" + ${like}::int,
        "dislikeCount" = "dislikeCount" + ${dislike}::int,
        "score"        = ("likeCount" + ${like}::int) - ("dislikeCount" + ${dislike}::int)
      WHERE "id" = ${commentId}::uuid
      RETURNING "likeCount", "dislikeCount", "score"
    `;

    const counters = rows[0];
    if (!counters) throw ApiException.notFound('Comment');
    return counters;
  }

  async applyReplyCountDelta(
    tx: PrismaTransaction,
    commentId: string,
    delta: number,
  ): Promise<void> {
    await tx.$executeRaw`
      UPDATE "comments" SET "replyCount" = greatest("replyCount" + ${delta}::int, 0)
      WHERE "id" = ${commentId}::uuid
    `;
  }

  async applyUserPostCountDelta(
    tx: PrismaTransaction,
    userId: string,
    delta: number,
  ): Promise<void> {
    await tx.$executeRaw`
      UPDATE "users" SET "postCount" = greatest("postCount" + ${delta}::int, 0)
      WHERE "id" = ${userId}::uuid
    `;
  }

  async applyUserCommentCountDelta(
    tx: PrismaTransaction,
    userId: string,
    delta: number,
  ): Promise<void> {
    await tx.$executeRaw`
      UPDATE "users" SET "commentCount" = greatest("commentCount" + ${delta}::int, 0)
      WHERE "id" = ${userId}::uuid
    `;
  }

  async applyTagPostCountDelta(
    tx: PrismaTransaction,
    tagIds: string[],
    delta: number,
  ): Promise<void> {
    if (tagIds.length === 0) return;
    await tx.$executeRaw`
      UPDATE "tags" SET "postCount" = greatest("postCount" + ${delta}::int, 0)
      WHERE "id" = ANY(${tagIds}::uuid[])
    `;
  }

  /**
   * Recomputes `hotScore` for a post from its stored counters — used when a post
   * is created (no deltas involved) so the row is immediately rankable.
   */
  async refreshPostRanking(tx: PrismaTransaction, postId: string): Promise<void> {
    await this.applyPostDelta(tx, postId, {});
  }
}
