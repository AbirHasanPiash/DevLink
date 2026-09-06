import { Injectable } from '@nestjs/common';
import {
  type CreatePostInput,
  type PostDetail,
  type PostQuery,
  type PostSort,
  type PostSummary,
  type ReactionType,
  type UpdatePostInput,
} from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { encodeCursor } from '../common/pagination/cursor';
import { CursorPaginated, buildCursorPage } from '../common/pagination/pagination';
import { buildExcerpt, estimateReadingMinutes } from '../common/utils/markdown';
import { buildPostSlug, isUuid } from '../common/utils/slug';
import { CountersService } from '../counters/counters.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TagsService } from '../tags/tags.service';
import { decodePostCursor, encodePostCursor } from './posts.cursor';
import {
  POST_INCLUDE,
  type PostRow,
  type ViewerContext,
  toPostDetail,
  toPostSummary,
} from './posts.mapper';

/** Relevance-ordered search pages with an opaque offset, kept behind the same cursor API. */
interface SearchCursor {
  s: 'search';
  o: number;
}

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: CountersService,
    private readonly tags: TagsService,
  ) {}

  /* ── Reads ───────────────────────────────────────────────────────────────── */

  async list(query: PostQuery, viewerId?: string): Promise<CursorPaginated<PostSummary>> {
    if (query.liked && !viewerId) {
      throw ApiException.unauthenticated('Sign in to see the posts you have liked');
    }

    if (query.q) return this.search(query, viewerId);

    const filters = this.buildFilters(query, viewerId);
    const cursor = decodePostCursor(query.cursor, query.sort);
    if (cursor) filters.push(this.keysetPredicate(query.sort, cursor));
    const where: Prisma.PostWhereInput = filters.length > 0 ? { AND: filters } : {};

    const rows = await this.prisma.post.findMany({
      where,
      include: POST_INCLUDE,
      orderBy: this.orderBy(query.sort),
      // One extra row tells us whether another page exists, without a COUNT(*).
      take: query.limit + 1,
    });

    const viewer = await this.viewerContext(rows.slice(0, query.limit), viewerId);
    return buildCursorPage(
      rows,
      query.limit,
      (row) => toPostSummary(row, viewer),
      (row) => encodePostCursor(query.sort, row),
    );
  }

  /**
   * Full-text search.
   *
   * PostgreSQL ranks the matches (`ts_rank_cd` over a GIN-indexed `tsvector`
   * with the title weighted above the body); we then hydrate the winning ids
   * through the same Prisma include as every other post query, so the response
   * shape is identical to the feed's.
   */
  private async search(query: PostQuery, viewerId?: string): Promise<CursorPaginated<PostSummary>> {
    const offset = this.decodeSearchCursor(query.cursor);
    const filters: Prisma.Sql[] = [];

    if (query.tag) {
      filters.push(Prisma.sql`
        AND EXISTS (
          SELECT 1 FROM "post_tags" pt
          JOIN "tags" t ON t."id" = pt."tagId"
          WHERE pt."postId" = p."id" AND t."slug" = ${query.tag}
        )`);
    }
    if (query.author) {
      filters.push(Prisma.sql`
        AND EXISTS (
          SELECT 1 FROM "users" u WHERE u."id" = p."authorId" AND u."username" = ${query.author}
        )`);
    }
    if (query.liked && viewerId) {
      filters.push(Prisma.sql`
        AND EXISTS (
          SELECT 1 FROM "reactions" r
          WHERE r."postId" = p."id" AND r."userId" = ${viewerId}::uuid AND r."type" = 'LIKE'
        )`);
    }

    const matches = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p."id"
      FROM "posts" p, websearch_to_tsquery('english', ${query.q}) AS q
      WHERE p."searchVector" @@ q
      ${filters.length > 0 ? Prisma.join(filters, ' ') : Prisma.empty}
      ORDER BY ts_rank_cd(p."searchVector", q) DESC, p."hotScore" DESC, p."id" DESC
      LIMIT ${query.limit + 1} OFFSET ${offset}
    `;

    const hasMore = matches.length > query.limit;
    const ids = (hasMore ? matches.slice(0, query.limit) : matches).map((row) => row.id);

    const rows = await this.prisma.post.findMany({
      where: { id: { in: ids } },
      include: POST_INCLUDE,
    });
    // `IN (…)` does not preserve order — restore the relevance ranking.
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered = ids.map((id) => byId.get(id)).filter((row): row is PostRow => Boolean(row));

    const viewer = await this.viewerContext(ordered, viewerId);
    return new CursorPaginated(
      ordered.map((row) => toPostSummary(row, viewer)),
      {
        limit: query.limit,
        count: ordered.length,
        hasMore,
        nextCursor: hasMore
          ? encodeCursor({ s: 'search', o: offset + query.limit } satisfies SearchCursor)
          : null,
      },
    );
  }

  async findOne(idOrSlug: string, viewerId?: string): Promise<PostDetail> {
    const row = await this.prisma.post.findFirst({
      where: isUuid(idOrSlug) ? { id: idOrSlug } : { slug: idOrSlug },
      include: POST_INCLUDE,
    });
    if (!row) throw ApiException.notFound('Post');

    const viewer = await this.viewerContext([row], viewerId);
    return toPostDetail(row, viewer);
  }

  /* ── Writes ──────────────────────────────────────────────────────────────── */

  async create(input: CreatePostInput, authorId: string): Promise<PostDetail> {
    const row = await this.prisma.$transaction(async (tx) => {
      const tagIds = await this.tags.resolveTagIds(tx, input.tags);

      const created = await tx.post.create({
        data: {
          authorId,
          title: input.title,
          slug: buildPostSlug(input.title),
          body: input.body,
          excerpt: buildExcerpt(input.body),
          readingMinutes: estimateReadingMinutes(input.body),
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
        select: { id: true },
      });

      await this.counters.applyTagPostCountDelta(tx, tagIds, 1);
      await this.counters.applyUserPostCountDelta(tx, authorId, 1);
      // Seeds `hotScore` from the row's own createdAt so it is rankable at once.
      await this.counters.refreshPostRanking(tx, created.id);

      return tx.post.findUniqueOrThrow({ where: { id: created.id }, include: POST_INCLUDE });
    });

    return toPostDetail(row, { userId: authorId });
  }

  async update(id: string, input: UpdatePostInput, userId: string): Promise<PostDetail> {
    const existing = await this.prisma.post.findUnique({
      where: { id },
      select: { id: true, authorId: true, tags: { select: { tagId: true } } },
    });
    if (!existing) throw ApiException.notFound('Post');
    if (existing.authorId !== userId) {
      throw ApiException.forbidden('You can only edit your own posts');
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.PostUpdateInput = { isEdited: true };

      if (input.title !== undefined) data.title = input.title;
      if (input.body !== undefined) {
        data.body = input.body;
        data.excerpt = buildExcerpt(input.body);
        data.readingMinutes = estimateReadingMinutes(input.body);
      }

      if (input.tags !== undefined) {
        const nextIds = await this.tags.resolveTagIds(tx, input.tags);
        const currentIds = existing.tags.map((link) => link.tagId);
        const added = nextIds.filter((tagId) => !currentIds.includes(tagId));
        const removed = currentIds.filter((tagId) => !nextIds.includes(tagId));

        if (removed.length > 0) {
          await tx.postTag.deleteMany({ where: { postId: id, tagId: { in: removed } } });
          await this.counters.applyTagPostCountDelta(tx, removed, -1);
        }
        if (added.length > 0) {
          await tx.postTag.createMany({ data: added.map((tagId) => ({ postId: id, tagId })) });
          await this.counters.applyTagPostCountDelta(tx, added, 1);
        }
      }

      await tx.post.update({ where: { id }, data });
      return tx.post.findUniqueOrThrow({ where: { id }, include: POST_INCLUDE });
    });

    // The slug is deliberately *not* regenerated on edit: permalinks that people
    // have already shared must keep working.
    return toPostDetail(row, { userId });
  }

  async remove(id: string, userId: string): Promise<void> {
    const existing = await this.prisma.post.findUnique({
      where: { id },
      select: { id: true, authorId: true, score: true, tags: { select: { tagId: true } } },
    });
    if (!existing) throw ApiException.notFound('Post');
    if (existing.authorId !== userId) {
      throw ApiException.forbidden('You can only delete your own posts');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.counters.applyTagPostCountDelta(
        tx,
        existing.tags.map((link) => link.tagId),
        -1,
      );
      await this.counters.applyUserPostCountDelta(tx, existing.authorId, -1);
      if (existing.score !== 0) {
        await tx.user.update({
          where: { id: existing.authorId },
          data: { reputation: { decrement: existing.score } },
        });
      }
      // Comments, reactions and tag links go with it (ON DELETE CASCADE).
      await tx.post.delete({ where: { id } });
    });
  }

  /* ── Internals ───────────────────────────────────────────────────────────── */

  private buildFilters(query: PostQuery, viewerId?: string): Prisma.PostWhereInput[] {
    const filters: Prisma.PostWhereInput[] = [];

    if (query.tag) filters.push({ tags: { some: { tag: { slug: query.tag } } } });
    if (query.author) filters.push({ author: { username: query.author } });
    if (query.liked && viewerId) {
      filters.push({ reactions: { some: { userId: viewerId, type: 'LIKE' } } });
    }

    return filters;
  }

  private orderBy(sort: PostSort): Prisma.PostOrderByWithRelationInput[] {
    switch (sort) {
      case 'hot':
        return [{ hotScore: 'desc' }, { id: 'desc' }];
      case 'top':
        return [{ score: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];
      case 'discussed':
        return [{ commentCount: 'desc' }, { score: 'desc' }, { id: 'desc' }];
      case 'new':
        return [{ createdAt: 'desc' }, { id: 'desc' }];
    }
  }

  /**
   * "Everything strictly after this sort key", expressed as an OR of
   * lexicographic comparisons — the standard keyset predicate.
   */
  private keysetPredicate(
    sort: PostSort,
    cursor: { v: number; w?: number; id: string },
  ): Prisma.PostWhereInput {
    switch (sort) {
      case 'hot':
        return {
          OR: [{ hotScore: { lt: cursor.v } }, { hotScore: cursor.v, id: { lt: cursor.id } }],
        };
      case 'new':
        return {
          OR: [
            { createdAt: { lt: new Date(cursor.v) } },
            { createdAt: new Date(cursor.v), id: { lt: cursor.id } },
          ],
        };
      case 'top': {
        const createdAt = new Date(cursor.w ?? 0);
        return {
          OR: [
            { score: { lt: cursor.v } },
            { score: cursor.v, createdAt: { lt: createdAt } },
            { score: cursor.v, createdAt, id: { lt: cursor.id } },
          ],
        };
      }
      case 'discussed': {
        const score = cursor.w ?? 0;
        return {
          OR: [
            { commentCount: { lt: cursor.v } },
            { commentCount: cursor.v, score: { lt: score } },
            { commentCount: cursor.v, score, id: { lt: cursor.id } },
          ],
        };
      }
    }
  }

  private decodeSearchCursor(cursor?: string): number {
    if (!cursor) return 0;
    try {
      const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
      const offset = (parsed as SearchCursor | null)?.o;
      return typeof offset === 'number' && offset >= 0 && offset <= 10_000 ? offset : 0;
    } catch {
      return 0;
    }
  }

  /**
   * Loads the caller's reaction for a page of posts in a single query, so a feed
   * of 20 cards costs 2 queries rather than 21.
   */
  private async viewerContext(rows: PostRow[], viewerId?: string): Promise<ViewerContext> {
    if (!viewerId || rows.length === 0) return { userId: viewerId };

    const reactions = await this.prisma.reaction.findMany({
      where: { userId: viewerId, postId: { in: rows.map((row) => row.id) } },
      select: { postId: true, type: true },
    });

    const map = new Map<string, ReactionType>();
    for (const reaction of reactions) {
      if (reaction.postId) map.set(reaction.postId, reaction.type);
    }
    return { userId: viewerId, reactions: map };
  }
}
