import { Injectable } from '@nestjs/common';
import type {
  DeveloperListItem,
  DeveloperProfile,
  DeveloperQuery,
  UpdateProfileInput,
} from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { OffsetPaginated, buildOffsetPage } from '../common/pagination/pagination';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toDeveloperListItem, toDeveloperProfile } from './developers.mapper';

/** Skills shown on a directory card. */
const TOP_SKILLS_TAKE = 4;

@Injectable()
export class DevelopersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The developer directory.
   *
   * Offset-paginated on purpose: unlike the feed, this list is stable enough
   * that page numbers are meaningful, and a visible total ("137 developers") is
   * part of what makes a directory useful.
   */
  async list(query: DeveloperQuery): Promise<OffsetPaginated<DeveloperListItem>> {
    const where: Prisma.UserWhereInput = {};
    const and: Prisma.UserWhereInput[] = [];

    if (query.q) {
      and.push({
        OR: [
          { name: { contains: query.q, mode: 'insensitive' } },
          { username: { contains: query.q, mode: 'insensitive' } },
          { headline: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    if (query.skill) {
      and.push({ skills: { some: { name: { equals: query.skill, mode: 'insensitive' } } } });
    }
    if (query.availableForWork !== undefined) {
      and.push({ availableForWork: query.availableForWork });
    }
    if (and.length > 0) where.AND = and;

    const orderBy: Prisma.UserOrderByWithRelationInput[] =
      query.sort === 'recent'
        ? [{ createdAt: 'desc' }, { id: 'desc' }]
        : query.sort === 'active'
          ? [{ postCount: 'desc' }, { commentCount: 'desc' }, { id: 'desc' }]
          : [{ reputation: 'desc' }, { postCount: 'desc' }, { id: 'desc' }];

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          skills: {
            orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            take: TOP_SKILLS_TAKE,
            select: { id: true, name: true, level: true },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return buildOffsetPage(rows, total, query.page, query.limit, toDeveloperListItem);
  }

  async findByUsername(username: string, viewerId?: string): Promise<DeveloperProfile> {
    const row = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      include: {
        skills: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
        experiences: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      },
    });
    if (!row) throw ApiException.notFound('Developer');
    return toDeveloperProfile(row, viewerId);
  }

  async findById(userId: string, viewerId?: string): Promise<DeveloperProfile> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        skills: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
        experiences: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      },
    });
    if (!row) throw ApiException.notFound('Developer');
    return toDeveloperProfile(row, viewerId);
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<DeveloperProfile> {
    // `undefined` means "leave alone"; `null` means "clear it".
    const data: Prisma.UserUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.headline !== undefined) data.headline = input.headline ?? null;
    if (input.bio !== undefined) data.bio = input.bio ?? null;
    if (input.location !== undefined) data.location = input.location ?? null;
    if (input.websiteUrl !== undefined) data.websiteUrl = input.websiteUrl ?? null;
    if (input.githubUrl !== undefined) data.githubUrl = input.githubUrl ?? null;
    if (input.linkedinUrl !== undefined) data.linkedinUrl = input.linkedinUrl ?? null;
    if (input.twitterUrl !== undefined) data.twitterUrl = input.twitterUrl ?? null;
    if (input.availableForWork !== undefined) data.availableForWork = input.availableForWork;

    await this.prisma.user.update({ where: { id: userId }, data });
    return this.findById(userId, userId);
  }
}
