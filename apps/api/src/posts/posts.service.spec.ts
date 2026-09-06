import { Test } from '@nestjs/testing';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { CountersService } from '../counters/counters.service';
import { PrismaService } from '../prisma/prisma.service';
import { TagsService } from '../tags/tags.service';
import { PostsService } from './posts.service';
import { decodePostCursor, encodePostCursor } from './posts.cursor';
import type { PostRow } from './posts.mapper';

const AUTHOR_ID = '01a0688a-0cea-7394-ba04-ea592044f721';
const OTHER_ID = '01a0688a-9999-7394-ba04-ea592044f721';
const POST_ID = '01a0688a-0d2b-7155-81d4-1fe047dd0a8e';

const postRow = (overrides: Record<string, unknown> = {}) =>
  ({
    id: POST_ID,
    authorId: AUTHOR_ID,
    title: 'Stop paginating with OFFSET',
    slug: 'stop-paginating-with-offset-abc123',
    body: '# Heading\n\nSome **body** text that is long enough to matter.',
    excerpt: 'Heading Some body text',
    readingMinutes: 1,
    likeCount: 4,
    dislikeCount: 1,
    commentCount: 2,
    score: 7,
    hotScore: 1873.5,
    isEdited: false,
    createdAt: new Date('2026-02-11T09:30:00Z'),
    updatedAt: new Date('2026-02-11T09:30:00Z'),
    author: { id: AUTHOR_ID, username: 'ada', name: 'Ada', headline: null, avatarUrl: null },
    tags: [{ postId: POST_ID, tagId: 't1', tag: { slug: 'postgresql', name: 'postgresql' } }],
    ...overrides,
  }) as unknown as PostRow;

describe('PostsService', () => {
  let service: PostsService;
  let prisma: PrismaMock;
  let counters: jest.Mocked<
    Pick<
      CountersService,
      'applyTagPostCountDelta' | 'applyUserPostCountDelta' | 'refreshPostRanking'
    >
  >;
  let tags: jest.Mocked<Pick<TagsService, 'resolveTagIds'>>;

  beforeEach(async () => {
    prisma = createPrismaMock();
    counters = {
      applyTagPostCountDelta: jest.fn().mockResolvedValue(undefined),
      applyUserPostCountDelta: jest.fn().mockResolvedValue(undefined),
      refreshPostRanking: jest.fn().mockResolvedValue(undefined),
    };
    tags = { resolveTagIds: jest.fn().mockResolvedValue(['tag-1', 'tag-2']) };

    const module = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CountersService, useValue: counters },
        { provide: TagsService, useValue: tags },
      ],
    }).compile();

    service = module.get(PostsService);
  });

  describe('create', () => {
    it('derives slug, excerpt and reading time from the submitted markdown', async () => {
      prisma.post.create.mockResolvedValue({ id: POST_ID } as never);
      prisma.post.findUniqueOrThrow.mockResolvedValue(postRow());

      await service.create(
        {
          title: 'Stop paginating with OFFSET',
          body: '# Heading\n\nBody text here.',
          tags: ['postgresql'],
        },
        AUTHOR_ID,
      );

      const data = prisma.post.create.mock.calls[0]?.[0]?.data as Record<string, unknown>;
      expect(data.slug).toMatch(/^stop-paginating-with-offset-[a-z0-9]{6}$/);
      expect(data.excerpt).toBe('Heading Body text here.');
      expect(data.readingMinutes).toBe(1);
    });

    it('bumps tag and author counters and seeds the ranking', async () => {
      prisma.post.create.mockResolvedValue({ id: POST_ID } as never);
      prisma.post.findUniqueOrThrow.mockResolvedValue(postRow());

      await service.create(
        { title: 'A title long enough', body: 'Body text here.', tags: ['a'] },
        AUTHOR_ID,
      );

      expect(counters.applyTagPostCountDelta).toHaveBeenCalledWith(prisma, ['tag-1', 'tag-2'], 1);
      expect(counters.applyUserPostCountDelta).toHaveBeenCalledWith(prisma, AUTHOR_ID, 1);
      expect(counters.refreshPostRanking).toHaveBeenCalledWith(prisma, POST_ID);
    });
  });

  describe('update', () => {
    it('keeps the slug stable so shared links keep working', async () => {
      prisma.post.findUnique.mockResolvedValue({
        id: POST_ID,
        authorId: AUTHOR_ID,
        tags: [],
      } as never);
      prisma.post.findUniqueOrThrow.mockResolvedValue(postRow());

      await service.update(POST_ID, { title: 'A completely different title' }, AUTHOR_ID);

      const data = prisma.post.update.mock.calls[0]?.[0]?.data as Record<string, unknown>;
      expect(data).not.toHaveProperty('slug');
      expect(data.isEdited).toBe(true);
    });

    it('recomputes the excerpt only when the body changes', async () => {
      prisma.post.findUnique.mockResolvedValue({
        id: POST_ID,
        authorId: AUTHOR_ID,
        tags: [],
      } as never);
      prisma.post.findUniqueOrThrow.mockResolvedValue(postRow());

      await service.update(POST_ID, { title: 'Only the title changed here' }, AUTHOR_ID);
      expect(prisma.post.update.mock.calls[0]?.[0]?.data).not.toHaveProperty('excerpt');

      await service.update(POST_ID, { body: 'A brand new body for the post.' }, AUTHOR_ID);
      expect(prisma.post.update.mock.calls[1]?.[0]?.data).toHaveProperty('excerpt');
    });

    it('adjusts tag counts by the difference, not by re-adding everything', async () => {
      prisma.post.findUnique.mockResolvedValue({
        id: POST_ID,
        authorId: AUTHOR_ID,
        tags: [{ tagId: 'tag-1' }, { tagId: 'tag-old' }],
      } as never);
      prisma.post.findUniqueOrThrow.mockResolvedValue(postRow());

      await service.update(POST_ID, { tags: ['keep', 'new'] }, AUTHOR_ID);

      expect(counters.applyTagPostCountDelta).toHaveBeenCalledWith(prisma, ['tag-old'], -1);
      expect(counters.applyTagPostCountDelta).toHaveBeenCalledWith(prisma, ['tag-2'], 1);
    });

    it("refuses to edit someone else's post", async () => {
      prisma.post.findUnique.mockResolvedValue({
        id: POST_ID,
        authorId: OTHER_ID,
        tags: [],
      } as never);
      await expect(
        service.update(POST_ID, { title: 'Hijacked title here' }, AUTHOR_ID),
      ).rejects.toThrow(/only edit your own/);
    });
  });

  describe('remove', () => {
    it('unwinds the author’s reputation by the post’s score', async () => {
      prisma.post.findUnique.mockResolvedValue({
        id: POST_ID,
        authorId: AUTHOR_ID,
        score: 17,
        tags: [{ tagId: 'tag-1' }],
      } as never);

      await service.remove(POST_ID, AUTHOR_ID);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: AUTHOR_ID },
        data: { reputation: { decrement: 17 } },
      });
      expect(counters.applyTagPostCountDelta).toHaveBeenCalledWith(prisma, ['tag-1'], -1);
      expect(prisma.post.delete).toHaveBeenCalledWith({ where: { id: POST_ID } });
    });

    it("refuses to delete someone else's post", async () => {
      prisma.post.findUnique.mockResolvedValue({
        id: POST_ID,
        authorId: OTHER_ID,
        score: 0,
        tags: [],
      } as never);
      await expect(service.remove(POST_ID, AUTHOR_ID)).rejects.toThrow(/only delete your own/);
    });
  });

  describe('findOne', () => {
    it('looks up by id when given a UUID and by slug otherwise', async () => {
      prisma.post.findFirst.mockResolvedValue(postRow());

      await service.findOne(POST_ID);
      expect(prisma.post.findFirst.mock.calls[0]?.[0]?.where).toEqual({ id: POST_ID });

      await service.findOne('a-readable-slug-abc123');
      expect(prisma.post.findFirst.mock.calls[1]?.[0]?.where).toEqual({
        slug: 'a-readable-slug-abc123',
      });
    });

    it('404s for a slug that does not exist', async () => {
      prisma.post.findFirst.mockResolvedValue(null);
      await expect(service.findOne('nope')).rejects.toThrow(/Post not found/);
    });
  });

  describe('list', () => {
    it('requires authentication for the "liked" feed', async () => {
      await expect(service.list({ sort: 'hot', limit: 20, liked: true } as never)).rejects.toThrow(
        /Sign in/,
      );
    });

    it('fetches one row beyond the page size to detect the next page', async () => {
      prisma.post.findMany.mockResolvedValue([] as never);
      await service.list({ sort: 'hot', limit: 20, liked: undefined } as never);
      expect(prisma.post.findMany.mock.calls[0]?.[0]?.take).toBe(21);
    });

    it('loads viewer reactions in a single extra query, not one per post', async () => {
      prisma.post.findMany.mockResolvedValue([postRow(), postRow({ id: 'p2' })] as never);
      prisma.reaction.findMany.mockResolvedValue([{ postId: POST_ID, type: 'LIKE' }] as never);

      const page = await service.list(
        { sort: 'hot', limit: 20, liked: undefined } as never,
        AUTHOR_ID,
      );

      expect(prisma.reaction.findMany).toHaveBeenCalledTimes(1);
      expect(page.items[0]?.viewerReaction).toBe('LIKE');
      expect(page.items[1]?.viewerReaction).toBeNull();
    });

    it('marks the caller as the author of their own posts', async () => {
      prisma.post.findMany.mockResolvedValue([postRow()] as never);
      prisma.reaction.findMany.mockResolvedValue([] as never);

      const mine = await service.list(
        { sort: 'new', limit: 20, liked: undefined } as never,
        AUTHOR_ID,
      );
      const theirs = await service.list(
        { sort: 'new', limit: 20, liked: undefined } as never,
        OTHER_ID,
      );

      expect(mine.items[0]?.isAuthor).toBe(true);
      expect(theirs.items[0]?.isAuthor).toBe(false);
    });
  });
});

describe('post cursors', () => {
  const row = postRow();

  it('round-trips every sort order', () => {
    for (const sort of ['hot', 'top', 'new', 'discussed'] as const) {
      const cursor = encodePostCursor(sort, row);
      expect(decodePostCursor(cursor, sort)).toMatchObject({ s: sort, id: row.id });
    }
  });

  it('carries the secondary sort key for the sorts that need one', () => {
    expect(decodePostCursor(encodePostCursor('top', row), 'top')).toHaveProperty('w');
    expect(decodePostCursor(encodePostCursor('hot', row), 'hot')).not.toHaveProperty('w');
  });

  it('refuses a cursor minted for a different sort order', () => {
    const hotCursor = encodePostCursor('hot', row);
    expect(() => decodePostCursor(hotCursor, 'new')).toThrow(/does not match the requested sort/);
  });

  it('encodes hotScore for hot and createdAt for new', () => {
    expect(decodePostCursor(encodePostCursor('hot', row), 'hot')?.v).toBe(row.hotScore);
    expect(decodePostCursor(encodePostCursor('new', row), 'new')?.v).toBe(row.createdAt.getTime());
  });
});
