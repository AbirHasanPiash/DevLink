import type { PostSort } from '@devlink/contracts';
import { asNumber, asString, decodeCursor, encodeCursor } from '../common/pagination/cursor';
import type { PostRow } from './posts.mapper';

/**
 * Keyset cursors, one shape per feed ordering.
 *
 * Each cursor carries the full sort key of the last row on the page, including
 * `id` as the final tie-breaker, so the "next page" predicate is a strict
 * lexicographic comparison and can never repeat or skip a row — even while
 * votes are moving posts around underneath the reader.
 *
 * The `s` field pins the cursor to the sort it was minted for; switching sorts
 * mid-pagination is rejected instead of silently returning nonsense.
 */
export interface PostCursor {
  s: PostSort;
  /** Primary sort value: hotScore, score, commentCount, or createdAt epoch ms. */
  v: number;
  /** Secondary value for `top` (createdAt epoch ms) and `discussed` (score). */
  w?: number;
  id: string;
}

export function encodePostCursor(sort: PostSort, row: PostRow): string {
  switch (sort) {
    case 'hot':
      return encodeCursor({ s: sort, v: row.hotScore, id: row.id });
    case 'top':
      return encodeCursor({ s: sort, v: row.score, w: row.createdAt.getTime(), id: row.id });
    case 'discussed':
      return encodeCursor({ s: sort, v: row.commentCount, w: row.score, id: row.id });
    case 'new':
      return encodeCursor({ s: sort, v: row.createdAt.getTime(), id: row.id });
  }
}

export function decodePostCursor(
  cursor: string | undefined,
  sort: PostSort,
): PostCursor | undefined {
  return decodeCursor<PostCursor>(cursor, (raw) => {
    if (raw.s !== sort) return null;
    const v = asNumber(raw.v);
    const id = asString(raw.id);
    if (v === null || id === null) return null;

    const needsSecondary = sort === 'top' || sort === 'discussed';
    const w = needsSecondary ? asNumber(raw.w) : undefined;
    if (needsSecondary && w === null) return null;

    return { s: sort, v, id, ...(w === null || w === undefined ? {} : { w }) };
  });
}
