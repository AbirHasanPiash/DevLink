import { Injectable } from '@nestjs/common';
import type { ReactionState, ReactionType } from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { CountersService, type CounterDelta } from '../counters/counters.service';
import { PrismaService, type PrismaTransaction } from '../prisma/prisma.service';

/**
 * Like / dislike on posts and comments.
 *
 * The API is deliberately idempotent rather than a toggle:
 *
 *   PUT    /…/reaction { type }  → the caller's reaction *is* `type`
 *   DELETE /…/reaction           → the caller has no reaction
 *
 * Re-sending the same PUT is a no-op instead of flipping state, so a double
 * click, a retried request or a duplicated optimistic update can never leave the
 * UI and the database disagreeing. The "click Like again to un-like" gesture is
 * the client choosing DELETE — a UI concern, not a protocol one.
 *
 * Uniqueness ("one reaction per user per target") is enforced by a database
 * constraint, not by this code, so it holds under concurrency too.
 */
@Injectable()
export class ReactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: CountersService,
  ) {}

  private deltaFor(from: ReactionType | null, to: ReactionType | null): CounterDelta {
    const delta: CounterDelta = { like: 0, dislike: 0 };
    if (from === 'LIKE') delta.like! -= 1;
    if (from === 'DISLIKE') delta.dislike! -= 1;
    if (to === 'LIKE') delta.like! += 1;
    if (to === 'DISLIKE') delta.dislike! += 1;
    return delta;
  }

  /* ── Posts ───────────────────────────────────────────────────────────────── */

  async setPostReaction(
    postId: string,
    userId: string,
    type: ReactionType,
  ): Promise<ReactionState> {
    return this.applyToPost(postId, userId, type);
  }

  async clearPostReaction(postId: string, userId: string): Promise<ReactionState> {
    return this.applyToPost(postId, userId, null);
  }

  private async applyToPost(
    postId: string,
    userId: string,
    next: ReactionType | null,
  ): Promise<ReactionState> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertExists(tx, 'post', postId);

      const existing = await tx.reaction.findUnique({
        where: { userId_postId: { userId, postId } },
        select: { id: true, type: true },
      });
      const current = existing?.type ?? null;

      if (current !== next) {
        if (existing && next === null) {
          await tx.reaction.delete({ where: { id: existing.id } });
        } else if (existing) {
          await tx.reaction.update({ where: { id: existing.id }, data: { type: next! } });
        } else {
          await tx.reaction.create({ data: { userId, postId, type: next! } });
        }
      }

      const counters = await this.counters.applyPostDelta(
        tx,
        postId,
        current === next ? {} : this.deltaFor(current, next),
      );

      return {
        targetType: 'POST',
        targetId: postId,
        viewerReaction: next,
        reactions: { likes: counters.likeCount, dislikes: counters.dislikeCount },
        score: counters.score,
      };
    });
  }

  /* ── Comments ────────────────────────────────────────────────────────────── */

  async setCommentReaction(
    commentId: string,
    userId: string,
    type: ReactionType,
  ): Promise<ReactionState> {
    return this.applyToComment(commentId, userId, type);
  }

  async clearCommentReaction(commentId: string, userId: string): Promise<ReactionState> {
    return this.applyToComment(commentId, userId, null);
  }

  private async applyToComment(
    commentId: string,
    userId: string,
    next: ReactionType | null,
  ): Promise<ReactionState> {
    return this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.findUnique({
        where: { id: commentId },
        select: { id: true, deletedAt: true },
      });
      if (!comment) throw ApiException.notFound('Comment');
      if (comment.deletedAt) {
        throw ApiException.validation('You cannot react to a deleted comment');
      }

      const existing = await tx.reaction.findUnique({
        where: { userId_commentId: { userId, commentId } },
        select: { id: true, type: true },
      });
      const current = existing?.type ?? null;

      if (current !== next) {
        if (existing && next === null) {
          await tx.reaction.delete({ where: { id: existing.id } });
        } else if (existing) {
          await tx.reaction.update({ where: { id: existing.id }, data: { type: next! } });
        } else {
          await tx.reaction.create({ data: { userId, commentId, type: next! } });
        }
      }

      const counters = await this.counters.applyCommentReactionDelta(
        tx,
        commentId,
        current === next ? {} : this.deltaFor(current, next),
      );

      return {
        targetType: 'COMMENT',
        targetId: commentId,
        viewerReaction: next,
        reactions: { likes: counters.likeCount, dislikes: counters.dislikeCount },
        score: counters.score,
      };
    });
  }

  private async assertExists(tx: PrismaTransaction, model: 'post', id: string): Promise<void> {
    const found = await tx.post.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw ApiException.notFound(model === 'post' ? 'Post' : 'Comment');
  }
}
