import { Test } from '@nestjs/testing';
import { MAX_COMMENT_DEPTH } from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { CountersService } from '../counters/counters.service';
import { PrismaService } from '../prisma/prisma.service';
import { CommentsService } from './comments.service';

const POST_ID = '01a0688a-0d2b-7155-81d4-1fe047dd0a8e';
const USER_ID = '01a0688a-0cea-7394-ba04-ea592044f721';
const OTHER_USER = '01a0688a-9999-7394-ba04-ea592044f721';

const author = {
  id: USER_ID,
  username: 'ada',
  name: 'Ada Okonkwo',
  headline: null,
  avatarUrl: null,
};

const commentRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'c1',
  postId: POST_ID,
  authorId: USER_ID,
  parentId: null,
  depth: 0,
  body: 'A comment',
  likeCount: 0,
  dislikeCount: 0,
  replyCount: 0,
  score: 0,
  isEdited: false,
  deletedAt: null,
  createdAt: new Date('2026-02-11T09:30:00Z'),
  updatedAt: new Date('2026-02-11T09:30:00Z'),
  author,
  post: { slug: 'a-post-slug' },
  ...overrides,
});

describe('CommentsService', () => {
  let service: CommentsService;
  let prisma: PrismaMock;
  let counters: jest.Mocked<
    Pick<CountersService, 'applyPostDelta' | 'applyUserCommentCountDelta' | 'applyReplyCountDelta'>
  >;

  beforeEach(async () => {
    prisma = createPrismaMock();
    counters = {
      applyPostDelta: jest.fn().mockResolvedValue({
        likeCount: 0,
        dislikeCount: 0,
        commentCount: 1,
        score: 2,
        hotScore: 1,
        authorId: 'author',
      }),
      applyUserCommentCountDelta: jest.fn().mockResolvedValue(undefined),
      applyReplyCountDelta: jest.fn().mockResolvedValue(undefined),
    };

    const module = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CountersService, useValue: counters },
      ],
    }).compile();

    service = module.get(CommentsService);
    prisma.post.findFirst.mockResolvedValue({ id: POST_ID } as never);
  });

  describe('create', () => {
    it('creates a top-level comment at depth 0 and re-ranks the post', async () => {
      prisma.comment.create.mockResolvedValue(commentRow());

      const comment = await service.create(POST_ID, { body: 'Hello' }, USER_ID);

      expect(prisma.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ depth: 0, parentId: null, postId: POST_ID }),
        }),
      );
      // A comment is worth engagement points, so the post's score moves.
      expect(counters.applyPostDelta).toHaveBeenCalledWith(prisma, POST_ID, { comment: 1 });
      expect(counters.applyUserCommentCountDelta).toHaveBeenCalledWith(prisma, USER_ID, 1);
      expect(comment.depth).toBe(0);
    });

    it('nests a reply one level below its parent', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'parent',
        postId: POST_ID,
        depth: 2,
        deletedAt: null,
      } as never);
      prisma.comment.create.mockResolvedValue(commentRow({ parentId: 'parent', depth: 3 }));

      const comment = await service.create(POST_ID, { body: 'Reply', parentId: 'parent' }, USER_ID);

      expect(comment.depth).toBe(3);
      expect(counters.applyReplyCountDelta).toHaveBeenCalledWith(prisma, 'parent', 1);
    });

    it(`refuses to nest deeper than ${MAX_COMMENT_DEPTH} levels`, async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'parent',
        postId: POST_ID,
        depth: MAX_COMMENT_DEPTH,
        deletedAt: null,
      } as never);

      await expect(
        service.create(POST_ID, { body: 'Too deep', parentId: 'parent' }, USER_ID),
      ).rejects.toThrow(/nested 5 levels deep/);
      expect(prisma.comment.create).not.toHaveBeenCalled();
    });

    it('refuses a parent that belongs to a different post', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'parent',
        postId: 'some-other-post',
        depth: 0,
        deletedAt: null,
      } as never);

      await expect(
        service.create(POST_ID, { body: 'Nope', parentId: 'parent' }, USER_ID),
      ).rejects.toThrow(/different post/);
    });

    it('refuses to reply to a deleted comment', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'parent',
        postId: POST_ID,
        depth: 0,
        deletedAt: new Date(),
      } as never);

      await expect(
        service.create(POST_ID, { body: 'Nope', parentId: 'parent' }, USER_ID),
      ).rejects.toThrow(/deleted comment/);
    });

    it('404s when the post does not exist', async () => {
      prisma.post.findFirst.mockResolvedValue(null);
      await expect(service.create('missing', { body: 'Hi' }, USER_ID)).rejects.toThrow(
        ApiException,
      );
    });
  });

  describe('update', () => {
    it('marks the comment as edited', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: USER_ID,
        deletedAt: null,
      } as never);
      prisma.comment.update.mockResolvedValue(commentRow({ isEdited: true }));
      prisma.reaction.findMany.mockResolvedValue([] as never);

      const comment = await service.update('c1', { body: 'Edited' }, USER_ID);

      expect(prisma.comment.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { body: 'Edited', isEdited: true } }),
      );
      expect(comment.isEdited).toBe(true);
    });

    it("refuses to edit someone else's comment", async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: OTHER_USER,
        deletedAt: null,
      } as never);

      await expect(service.update('c1', { body: 'Hijack' }, USER_ID)).rejects.toThrow(
        /only edit your own/,
      );
    });
  });

  describe('remove', () => {
    it('hard-deletes a leaf comment', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: USER_ID,
        postId: POST_ID,
        parentId: 'parent',
        replyCount: 0,
        deletedAt: null,
      } as never);

      await service.remove('c1', USER_ID);

      expect(prisma.comment.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
      expect(counters.applyReplyCountDelta).toHaveBeenCalledWith(prisma, 'parent', -1);
      expect(counters.applyPostDelta).toHaveBeenCalledWith(prisma, POST_ID, { comment: -1 });
    });

    it('tombstones a comment that has replies, so the thread survives', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: USER_ID,
        postId: POST_ID,
        parentId: null,
        replyCount: 4,
        deletedAt: null,
      } as never);

      await service.remove('c1', USER_ID);

      expect(prisma.comment.delete).not.toHaveBeenCalled();
      expect(prisma.comment.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { deletedAt: expect.any(Date), body: '' },
      });
      // Votes on a tombstone are meaningless.
      expect(prisma.reaction.deleteMany).toHaveBeenCalledWith({ where: { commentId: 'c1' } });
    });

    it('is idempotent for an already-deleted comment', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: USER_ID,
        postId: POST_ID,
        parentId: null,
        replyCount: 0,
        deletedAt: new Date(),
      } as never);

      await service.remove('c1', USER_ID);

      expect(prisma.comment.delete).not.toHaveBeenCalled();
      expect(counters.applyPostDelta).not.toHaveBeenCalled();
    });

    it("refuses to delete someone else's comment", async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: OTHER_USER,
        postId: POST_ID,
        parentId: null,
        replyCount: 0,
        deletedAt: null,
      } as never);

      await expect(service.remove('c1', USER_ID)).rejects.toThrow(/only delete your own/);
    });
  });

  describe('thread assembly', () => {
    it('nests replies under their parents and reports what was withheld', async () => {
      const root = commentRow({ id: 'root', replyCount: 5 });
      const reply = commentRow({ id: 'reply-1', parentId: 'root', depth: 1 });

      prisma.comment.findMany
        .mockResolvedValueOnce([root] as never) // top-level page
        .mockResolvedValueOnce([reply] as never) // reply preview, level 1
        .mockResolvedValueOnce([] as never); // reply preview, level 2
      prisma.$queryRaw
        .mockResolvedValueOnce([{ id: 'reply-1' }] as never)
        .mockResolvedValueOnce([] as never);

      const page = await service.listForPost(POST_ID, { sort: 'best', limit: 20 });

      expect(page.items).toHaveLength(1);
      expect(page.items[0]?.replies.map((r) => r.id)).toEqual(['reply-1']);
      // 5 replies exist, 1 was returned.
      expect(page.items[0]?.hiddenReplyCount).toBe(4);
    });

    it('returns a tombstone with no author and no body for a deleted comment', async () => {
      prisma.comment.findMany.mockResolvedValueOnce([
        commentRow({ deletedAt: new Date(), body: '' }),
      ] as never);
      prisma.$queryRaw.mockResolvedValue([] as never);

      const page = await service.listForPost(POST_ID, { sort: 'new', limit: 20 });

      expect(page.items[0]?.isDeleted).toBe(true);
      expect(page.items[0]?.author).toBeNull();
      expect(page.items[0]?.body).toBe('');
    });
  });
});
