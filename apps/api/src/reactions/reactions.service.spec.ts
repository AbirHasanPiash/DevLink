import { Test } from '@nestjs/testing';
import { COMMENT_WEIGHT } from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { CountersService, type CounterDelta } from '../counters/counters.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReactionsService } from './reactions.service';

const POST_ID = '01a0688a-0d2b-7155-81d4-1fe047dd0a8e';
const COMMENT_ID = '01a0688a-1111-7155-81d4-1fe047dd0a8e';
const USER_ID = '01a0688a-0cea-7394-ba04-ea592044f721';

describe('ReactionsService', () => {
  let service: ReactionsService;
  let prisma: PrismaMock;
  let counters: jest.Mocked<Pick<CountersService, 'applyPostDelta' | 'applyCommentReactionDelta'>>;

  /** Captures the delta the service asked the counters layer to apply. */
  const lastPostDelta = (): CounterDelta =>
    counters.applyPostDelta.mock.calls.at(-1)?.[2] as CounterDelta;

  beforeEach(async () => {
    prisma = createPrismaMock();
    counters = {
      applyPostDelta: jest.fn().mockResolvedValue({
        likeCount: 1,
        dislikeCount: 0,
        commentCount: 0,
        score: 1,
        hotScore: 1,
        authorId: 'author',
      }),
      applyCommentReactionDelta: jest
        .fn()
        .mockResolvedValue({ likeCount: 1, dislikeCount: 0, score: 1 }),
    };

    const module = await Test.createTestingModule({
      providers: [
        ReactionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CountersService, useValue: counters },
      ],
    }).compile();

    service = module.get(ReactionsService);
    prisma.post.findUnique.mockResolvedValue({ id: POST_ID } as never);
  });

  describe('setting a reaction on a post', () => {
    it('creates the reaction when there is none', async () => {
      prisma.reaction.findUnique.mockResolvedValue(null);

      const state = await service.setPostReaction(POST_ID, USER_ID, 'LIKE');

      expect(prisma.reaction.create).toHaveBeenCalledWith({
        data: { userId: USER_ID, postId: POST_ID, type: 'LIKE' },
      });
      expect(lastPostDelta()).toEqual({ like: 1, dislike: 0 });
      expect(state.viewerReaction).toBe('LIKE');
    });

    it('is idempotent — re-sending the same reaction changes nothing', async () => {
      prisma.reaction.findUnique.mockResolvedValue({ id: 'r1', type: 'LIKE' } as never);

      const state = await service.setPostReaction(POST_ID, USER_ID, 'LIKE');

      expect(prisma.reaction.create).not.toHaveBeenCalled();
      expect(prisma.reaction.update).not.toHaveBeenCalled();
      expect(prisma.reaction.delete).not.toHaveBeenCalled();
      // A zero delta still recomputes ranking, but moves no counter.
      expect(lastPostDelta()).toEqual({});
      expect(state.viewerReaction).toBe('LIKE');
    });

    it('switching like → dislike moves both counters in one step', async () => {
      prisma.reaction.findUnique.mockResolvedValue({ id: 'r1', type: 'LIKE' } as never);

      await service.setPostReaction(POST_ID, USER_ID, 'DISLIKE');

      expect(prisma.reaction.update).toHaveBeenCalledWith({
        where: { id: 'r1' },
        data: { type: 'DISLIKE' },
      });
      expect(lastPostDelta()).toEqual({ like: -1, dislike: 1 });
    });

    it('removing a reaction deletes the row and decrements its counter', async () => {
      prisma.reaction.findUnique.mockResolvedValue({ id: 'r1', type: 'DISLIKE' } as never);

      const state = await service.clearPostReaction(POST_ID, USER_ID);

      expect(prisma.reaction.delete).toHaveBeenCalledWith({ where: { id: 'r1' } });
      expect(lastPostDelta()).toEqual({ like: 0, dislike: -1 });
      expect(state.viewerReaction).toBeNull();
    });

    it('clearing a reaction that was never set is a no-op', async () => {
      prisma.reaction.findUnique.mockResolvedValue(null);

      await service.clearPostReaction(POST_ID, USER_ID);

      expect(prisma.reaction.delete).not.toHaveBeenCalled();
      expect(lastPostDelta()).toEqual({});
    });

    it('returns the authoritative counts so the client can reconcile', async () => {
      prisma.reaction.findUnique.mockResolvedValue(null);
      counters.applyPostDelta.mockResolvedValue({
        likeCount: 12,
        dislikeCount: 3,
        commentCount: 4,
        score: 12 - 3 + 4 * COMMENT_WEIGHT,
        hotScore: 5,
        authorId: 'author',
      });

      const state = await service.setPostReaction(POST_ID, USER_ID, 'LIKE');

      expect(state).toEqual({
        targetType: 'POST',
        targetId: POST_ID,
        viewerReaction: 'LIKE',
        reactions: { likes: 12, dislikes: 3 },
        score: 17,
      });
    });

    it('404s for a post that does not exist', async () => {
      prisma.post.findUnique.mockResolvedValue(null);

      await expect(service.setPostReaction(POST_ID, USER_ID, 'LIKE')).rejects.toThrow(ApiException);
      expect(counters.applyPostDelta).not.toHaveBeenCalled();
    });
  });

  describe('setting a reaction on a comment', () => {
    beforeEach(() => {
      prisma.comment.findUnique.mockResolvedValue({ id: COMMENT_ID, deletedAt: null } as never);
    });

    it('creates the reaction and returns comment counts', async () => {
      prisma.reaction.findUnique.mockResolvedValue(null);

      const state = await service.setCommentReaction(COMMENT_ID, USER_ID, 'LIKE');

      expect(prisma.reaction.create).toHaveBeenCalledWith({
        data: { userId: USER_ID, commentId: COMMENT_ID, type: 'LIKE' },
      });
      expect(state.targetType).toBe('COMMENT');
      expect(state.score).toBe(1);
    });

    it('refuses to react to a deleted comment', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: COMMENT_ID,
        deletedAt: new Date(),
      } as never);

      await expect(service.setCommentReaction(COMMENT_ID, USER_ID, 'LIKE')).rejects.toThrow(
        /deleted comment/,
      );
    });

    it('404s for an unknown comment', async () => {
      prisma.comment.findUnique.mockResolvedValue(null);
      await expect(service.clearCommentReaction(COMMENT_ID, USER_ID)).rejects.toThrow(
        /Comment not found/,
      );
    });
  });
});
