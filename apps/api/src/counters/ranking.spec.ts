import {
  COMMENT_WEIGHT,
  RANKING_EPOCH_SECONDS,
  RANKING_GRAVITY_SECONDS,
  calculateHotScore,
  calculateScore,
} from '@devlink/contracts';

describe('ranking', () => {
  describe('calculateScore', () => {
    it('implements (likes - dislikes) + commentCount * COMMENT_WEIGHT', () => {
      expect(calculateScore({ likeCount: 10, dislikeCount: 3, commentCount: 4 })).toBe(
        10 - 3 + 4 * COMMENT_WEIGHT,
      );
    });

    it('is zero for an untouched post', () => {
      expect(calculateScore({ likeCount: 0, dislikeCount: 0, commentCount: 0 })).toBe(0);
    });

    it('can go negative when a post is disliked into the ground', () => {
      expect(calculateScore({ likeCount: 1, dislikeCount: 9, commentCount: 0 })).toBe(-8);
    });

    it('weights a comment above a like — engagement beats a drive-by vote', () => {
      const oneComment = calculateScore({ likeCount: 0, dislikeCount: 0, commentCount: 1 });
      const oneLike = calculateScore({ likeCount: 1, dislikeCount: 0, commentCount: 0 });
      expect(oneComment).toBeGreaterThan(oneLike);
    });
  });

  describe('calculateHotScore', () => {
    const at = (iso: string) => new Date(iso);

    it('adds a time bonus so a newer post with the same score ranks higher', () => {
      const counts = { likeCount: 5, dislikeCount: 0, commentCount: 0 };
      const older = calculateHotScore(counts, at('2026-01-01T00:00:00Z'));
      const newer = calculateHotScore(counts, at('2026-01-02T00:00:00Z'));
      expect(newer).toBeGreaterThan(older);
    });

    it('is logarithmic: the 100th vote moves it far less than the 10th', () => {
      const when = at('2026-01-01T00:00:00Z');
      const at10 = calculateHotScore({ likeCount: 10, dislikeCount: 0, commentCount: 0 }, when);
      const at11 = calculateHotScore({ likeCount: 11, dislikeCount: 0, commentCount: 0 }, when);
      const at100 = calculateHotScore({ likeCount: 100, dislikeCount: 0, commentCount: 0 }, when);
      const at101 = calculateHotScore({ likeCount: 101, dislikeCount: 0, commentCount: 0 }, when);

      expect(at11 - at10).toBeGreaterThan(at101 - at100);
    });

    it('lets a fresh modest post out-rank an old excellent one', () => {
      const now = Date.now();
      const old = calculateHotScore(
        { likeCount: 200, dislikeCount: 0, commentCount: 40 },
        new Date(now - 30 * 24 * 60 * 60 * 1000),
      );
      const fresh = calculateHotScore(
        { likeCount: 6, dislikeCount: 0, commentCount: 2 },
        new Date(now),
      );
      expect(fresh).toBeGreaterThan(old);
    });

    it('does not blow up on a zero score (log10(0) would be -Infinity)', () => {
      const value = calculateHotScore(
        { likeCount: 0, dislikeCount: 0, commentCount: 0 },
        at('2026-01-01T00:00:00Z'),
      );
      expect(Number.isFinite(value)).toBe(true);
    });

    it('keeps the sign of a negative score', () => {
      const when = at('2026-01-01T00:00:00Z');
      const negative = calculateHotScore({ likeCount: 0, dislikeCount: 50, commentCount: 0 }, when);
      const neutral = calculateHotScore({ likeCount: 0, dislikeCount: 0, commentCount: 0 }, when);
      expect(negative).toBeLessThan(neutral);
    });

    it('matches the formula documented in the README', () => {
      const createdAt = new Date('2026-06-01T12:00:00Z');
      const counts = { likeCount: 12, dislikeCount: 2, commentCount: 3 };
      const score = calculateScore(counts); // 12 - 2 + 3*2 = 16

      const expected =
        Math.sign(score) * Math.log10(Math.abs(score)) +
        (createdAt.getTime() / 1000 - RANKING_EPOCH_SECONDS) / RANKING_GRAVITY_SECONDS;

      expect(calculateHotScore(counts, createdAt)).toBeCloseTo(expected, 6);
    });

    it('accepts a Date, an ISO string or an epoch number interchangeably', () => {
      const counts = { likeCount: 3, dislikeCount: 1, commentCount: 1 };
      const iso = '2026-03-04T05:06:07.000Z';
      const date = new Date(iso);

      expect(calculateHotScore(counts, iso)).toBe(calculateHotScore(counts, date));
      expect(calculateHotScore(counts, date.getTime())).toBe(calculateHotScore(counts, date));
    });
  });
});
