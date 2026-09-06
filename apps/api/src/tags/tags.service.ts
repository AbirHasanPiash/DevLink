import { Injectable } from '@nestjs/common';
import type { Tag, TagQuery } from '@devlink/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type { PrismaTransaction } from '../prisma/prisma.service';

/**
 * Tags are created on demand from post submissions.
 *
 * `slug` is the canonical identity (already normalised by the contract), while
 * `name` keeps the first spelling a human typed, so `Nest.js` displays nicely
 * even though it is stored under `nest-js`.
 */
@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Upserts each tag and returns their ids, preserving the submitted order. */
  async resolveTagIds(tx: PrismaTransaction, slugs: string[]): Promise<string[]> {
    if (slugs.length === 0) return [];

    const ids: string[] = [];
    for (const slug of slugs) {
      const tag = await tx.tag.upsert({
        where: { slug },
        update: {},
        create: { slug, name: slug },
        select: { id: true },
      });
      ids.push(tag.id);
    }
    return ids;
  }

  async list(query: TagQuery): Promise<Tag[]> {
    const tags = await this.prisma.tag.findMany({
      where: query.q ? { slug: { startsWith: query.q.toLowerCase() } } : undefined,
      orderBy: [{ postCount: 'desc' }, { slug: 'asc' }],
      take: query.limit,
    });

    return tags.map((tag) => ({
      id: tag.id,
      slug: tag.slug,
      name: tag.name,
      postCount: tag.postCount,
    }));
  }

  async findBySlug(slug: string): Promise<Tag | null> {
    const tag = await this.prisma.tag.findUnique({ where: { slug } });
    return tag ? { id: tag.id, slug: tag.slug, name: tag.name, postCount: tag.postCount } : null;
  }
}
