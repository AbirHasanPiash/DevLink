import type { CommentSort } from '@devlink/contracts';
import { asNumber, asString, decodeCursor, encodeCursor } from '../common/pagination/cursor';
import type { CommentRow } from './comments.mapper';

export interface CommentCursor {
  s: CommentSort;
  /** score for `best`, createdAt epoch ms for `new` / `old`. */
  v: number;
  /** createdAt epoch ms, used as the secondary key for `best`. */
  w?: number;
  id: string;
}

export function encodeCommentCursor(sort: CommentSort, row: CommentRow): string {
  return sort === 'best'
    ? encodeCursor({ s: sort, v: row.score, w: row.createdAt.getTime(), id: row.id })
    : encodeCursor({ s: sort, v: row.createdAt.getTime(), id: row.id });
}

export function decodeCommentCursor(
  cursor: string | undefined,
  sort: CommentSort,
): CommentCursor | undefined {
  return decodeCursor<CommentCursor>(cursor, (raw) => {
    if (raw.s !== sort) return null;
    const v = asNumber(raw.v);
    const id = asString(raw.id);
    if (v === null || id === null) return null;

    if (sort === 'best') {
      const w = asNumber(raw.w);
      if (w === null) return null;
      return { s: sort, v, w, id };
    }
    return { s: sort, v, id };
  });
}
