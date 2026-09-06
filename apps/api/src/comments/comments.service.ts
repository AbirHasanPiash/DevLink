import { Injectable } from '@nestjs/common';
import {
  MAX_COMMENT_DEPTH,
  REPLY_PREVIEW_COUNT,
  type Comment as CommentContract,
  type CommentQuery,
  type CommentSort,
  type CreateCommentInput,
  type ReactionType,
  type ReplyQuery,
  type UpdateCommentInput,
} from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { CursorPaginated, buildCursorPage } from '../common/pagination/pagination';
import { isUuid } from '../common/utils/slug';
import { CountersService } from '../counters/counters.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { decodeCommentCursor, encodeCommentCursor } from './comments.cursor';
import { COMMENT_INCLUDE, type CommentRow, type CommentViewer, toComment } from './comments.mapper';

/**
 * How many levels of replies are eagerly returned with a page of top-level
 * comments. Deeper replies are fetched on demand from `/comments/:id/replies`.
 * Two levels means the overwhelming majority of real threads arrive complete in
 * the first request, while the response size stays bounded no matter how
 * pathological the thread is.
 */
const PREVIEW_LEVELS = 2;

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: CountersService,
  ) {}

  /* ── Reads ───────────────────────────────────────────────────────────────── */

  async listForPost(
    postIdOrSlug: string,
    query: CommentQuery,
    viewerId?: string,
  ): Promise<CursorPaginated<CommentContract>> {
    const post = await this.prisma.post.findFirst({
      where: isUuid(postIdOrSlug) ? { id: postIdOrSlug } : { slug: postIdOrSlug },
      select: { id: true },
    });
    if (!post) throw ApiException.notFound('Post');

    const where: Prisma.CommentWhereInput = { postId: post.id, parentId: null };
    const cursor = decodeCommentCursor(query.cursor, query.sort);
    if (cursor) where.AND = [this.keysetPredicate(query.sort, cursor)];

    const roots = await this.prisma.comment.findMany({
      where,
      include: COMMENT_INCLUDE,
      orderBy: this.orderBy(query.sort),
      take: query.limit + 1,
    });

    const page = roots.length > query.limit ? roots.slice(0, query.limit) : roots;
    const previews = await this.loadReplyPreviews(page.map((row) => row.id));
    const viewer = await this.viewerContext([...page, ...previews], viewerId);
    const tree = this.assemble(page, previews, viewer);
    const byId = new Map(tree.map((node) => [node.id, node]));

    return buildCursorPage(
      roots,
      query.limit,
      (row) => byId.get(row.id) ?? toComment(row, viewer),
      (row) => encodeCommentCursor(query.sort, row),
    );
  }

  /** Paginated direct replies to one comment, oldest first (conversation order). */
  async listReplies(
    commentId: string,
    query: ReplyQuery,
    viewerId?: string,
  ): Promise<CursorPaginated<CommentContract>> {
    const parent = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true },
    });
    if (!parent) throw ApiException.notFound('Comment');

    const cursor = decodeCommentCursor(query.cursor, 'old');
    const rows = await this.prisma.comment.findMany({
      where: {
        parentId: commentId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { gt: new Date(cursor.v) } },
                { createdAt: new Date(cursor.v), id: { gt: cursor.id } },
              ],
            }
          : {}),
      },
      include: COMMENT_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
    });

    const page = rows.length > query.limit ? rows.slice(0, query.limit) : rows;
    const grandchildren = await this.loadReplyPreviews(page.map((row) => row.id));
    const viewer = await this.viewerContext([...page, ...grandchildren], viewerId);
    const tree = this.assemble(page, grandchildren, viewer);
    const byId = new Map(tree.map((node) => [node.id, node]));

    return buildCursorPage(
      rows,
      query.limit,
      (row) => byId.get(row.id) ?? toComment(row, viewer),
      (row) => encodeCommentCursor('old', row),
    );
  }

  async findOne(id: string, viewerId?: string): Promise<CommentContract> {
    const row = await this.prisma.comment.findUnique({ where: { id }, include: COMMENT_INCLUDE });
    if (!row) throw ApiException.notFound('Comment');
    const viewer = await this.viewerContext([row], viewerId);
    return toComment(row, viewer);
  }

  /* ── Writes ──────────────────────────────────────────────────────────────── */

  async create(
    postIdOrSlug: string,
    input: CreateCommentInput,
    authorId: string,
  ): Promise<CommentContract> {
    const post = await this.prisma.post.findFirst({
      where: isUuid(postIdOrSlug) ? { id: postIdOrSlug } : { slug: postIdOrSlug },
      select: { id: true },
    });
    if (!post) throw ApiException.notFound('Post');

    let depth = 0;
    if (input.parentId) {
      const parent = await this.prisma.comment.findUnique({
        where: { id: input.parentId },
        select: { id: true, postId: true, depth: true, deletedAt: true },
      });
      if (!parent) throw ApiException.notFound('Parent comment');
      if (parent.postId !== post.id) {
        throw ApiException.validation('That comment belongs to a different post', [
          { field: 'parentId', code: 'parent_post_mismatch', message: 'Parent is on another post' },
        ]);
      }
      if (parent.deletedAt) {
        throw ApiException.validation('You cannot reply to a deleted comment', [
          { field: 'parentId', code: 'parent_deleted', message: 'Parent comment was deleted' },
        ]);
      }
      depth = parent.depth + 1;
      if (depth > MAX_COMMENT_DEPTH) {
        throw ApiException.validation(
          `Replies can only be nested ${MAX_COMMENT_DEPTH} levels deep — reply to the parent comment instead`,
          [{ field: 'parentId', code: 'max_depth', message: 'Maximum thread depth reached' }],
        );
      }
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: {
          postId: post.id,
          authorId,
          parentId: input.parentId ?? null,
          depth,
          body: input.body,
        },
        include: COMMENT_INCLUDE,
      });

      // A comment is worth COMMENT_WEIGHT points of the post's score, so this
      // also re-ranks the post.
      await this.counters.applyPostDelta(tx, post.id, { comment: 1 });
      await this.counters.applyUserCommentCountDelta(tx, authorId, 1);
      if (input.parentId) await this.counters.applyReplyCountDelta(tx, input.parentId, 1);

      return created;
    });

    return toComment(row, { userId: authorId });
  }

  async update(id: string, input: UpdateCommentInput, userId: string): Promise<CommentContract> {
    const existing = await this.prisma.comment.findUnique({
      where: { id },
      select: { id: true, authorId: true, deletedAt: true },
    });
    if (!existing) throw ApiException.notFound('Comment');
    if (existing.authorId !== userId) {
      throw ApiException.forbidden('You can only edit your own comments');
    }
    if (existing.deletedAt) throw ApiException.validation('This comment was deleted');

    const row = await this.prisma.comment.update({
      where: { id },
      data: { body: input.body, isEdited: true },
      include: COMMENT_INCLUDE,
    });
    const viewer = await this.viewerContext([row], userId);
    return toComment(row, viewer);
  }

  /**
   * A comment with replies is soft-deleted so the conversation hanging off it
   * survives; a leaf is removed outright. Either way the post loses the
   * engagement point the comment earned it.
   */
  async remove(id: string, userId: string): Promise<void> {
    const existing = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        id: true,
        authorId: true,
        postId: true,
        parentId: true,
        replyCount: true,
        deletedAt: true,
      },
    });
    if (!existing) throw ApiException.notFound('Comment');
    if (existing.authorId !== userId) {
      throw ApiException.forbidden('You can only delete your own comments');
    }
    if (existing.deletedAt) return;

    await this.prisma.$transaction(async (tx) => {
      if (existing.replyCount > 0) {
        await tx.comment.update({
          where: { id },
          data: { deletedAt: new Date(), body: '' },
        });
        // Reactions on a tombstone are meaningless — drop them and their counts.
        await tx.reaction.deleteMany({ where: { commentId: id } });
        await tx.comment.update({
          where: { id },
          data: { likeCount: 0, dislikeCount: 0, score: 0 },
        });
      } else {
        await tx.comment.delete({ where: { id } });
        if (existing.parentId) {
          await this.counters.applyReplyCountDelta(tx, existing.parentId, -1);
        }
      }

      await this.counters.applyPostDelta(tx, existing.postId, { comment: -1 });
      await this.counters.applyUserCommentCountDelta(tx, existing.authorId, -1);
    });
  }

  /* ── Internals ───────────────────────────────────────────────────────────── */

  private orderBy(sort: CommentSort): Prisma.CommentOrderByWithRelationInput[] {
    switch (sort) {
      case 'best':
        return [{ score: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];
      case 'new':
        return [{ createdAt: 'desc' }, { id: 'desc' }];
      case 'old':
        return [{ createdAt: 'asc' }, { id: 'asc' }];
    }
  }

  private keysetPredicate(
    sort: CommentSort,
    cursor: { v: number; w?: number; id: string },
  ): Prisma.CommentWhereInput {
    switch (sort) {
      case 'best': {
        const createdAt = new Date(cursor.w ?? 0);
        return {
          OR: [
            { score: { lt: cursor.v } },
            { score: cursor.v, createdAt: { lt: createdAt } },
            { score: cursor.v, createdAt, id: { lt: cursor.id } },
          ],
        };
      }
      case 'new':
        return {
          OR: [
            { createdAt: { lt: new Date(cursor.v) } },
            { createdAt: new Date(cursor.v), id: { lt: cursor.id } },
          ],
        };
      case 'old':
        return {
          OR: [
            { createdAt: { gt: new Date(cursor.v) } },
            { createdAt: new Date(cursor.v), id: { gt: cursor.id } },
          ],
        };
    }
  }

  /**
   * Loads the first {@link REPLY_PREVIEW_COUNT} replies for each of the given
   * parents, for {@link PREVIEW_LEVELS} levels.
   *
   * The candidate ids come from a window function (`row_number() OVER (PARTITION
   * BY "parentId" …)`), so a comment with 10 000 replies still contributes only
   * three rows — the naive `WHERE parentId IN (…)` would drag all of them into
   * memory to throw almost all of them away.
   */
  private async loadReplyPreviews(rootIds: string[]): Promise<CommentRow[]> {
    const collected: CommentRow[] = [];
    let parentIds = rootIds;

    for (let level = 0; level < PREVIEW_LEVELS && parentIds.length > 0; level += 1) {
      const ranked = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM (
          SELECT c."id",
                 row_number() OVER (
                   PARTITION BY c."parentId" ORDER BY c."createdAt" ASC, c."id" ASC
                 ) AS rn
          FROM "comments" c
          WHERE c."parentId" = ANY(${parentIds}::uuid[])
        ) ranked
        WHERE rn <= ${REPLY_PREVIEW_COUNT}
      `;

      if (ranked.length === 0) break;

      const rows = await this.prisma.comment.findMany({
        where: { id: { in: ranked.map((row) => row.id) } },
        include: COMMENT_INCLUDE,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });

      collected.push(...rows);
      parentIds = rows.map((row) => row.id);
    }

    return collected;
  }

  /** Turns a flat list of rows into the nested reply structure the client renders. */
  private assemble(
    roots: CommentRow[],
    descendants: CommentRow[],
    viewer: CommentViewer,
  ): CommentContract[] {
    const childrenByParent = new Map<string, CommentRow[]>();
    for (const row of descendants) {
      if (!row.parentId) continue;
      const bucket = childrenByParent.get(row.parentId);
      if (bucket) bucket.push(row);
      else childrenByParent.set(row.parentId, [row]);
    }

    const build = (row: CommentRow): CommentContract =>
      toComment(row, viewer, (childrenByParent.get(row.id) ?? []).map(build));

    return roots.map(build);
  }

  private async viewerContext(rows: CommentRow[], viewerId?: string): Promise<CommentViewer> {
    if (!viewerId || rows.length === 0) return { userId: viewerId };

    const reactions = await this.prisma.reaction.findMany({
      where: { userId: viewerId, commentId: { in: rows.map((row) => row.id) } },
      select: { commentId: true, type: true },
    });

    const map = new Map<string, ReactionType>();
    for (const reaction of reactions) {
      if (reaction.commentId) map.set(reaction.commentId, reaction.type);
    }
    return { userId: viewerId, reactions: map };
  }
}
