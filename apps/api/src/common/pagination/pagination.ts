import { type CursorPageMeta, type OffsetPageMeta } from '@devlink/contracts';

/**
 * Marker wrappers returned by services. The response interceptor recognises
 * them and lifts `pagination` into the envelope's `meta`, so controllers never
 * hand-assemble the envelope.
 */
export class CursorPaginated<T> {
  constructor(
    readonly items: T[],
    readonly pagination: CursorPageMeta,
  ) {}
}

export class OffsetPaginated<T> {
  constructor(
    readonly items: T[],
    readonly pagination: OffsetPageMeta,
  ) {}
}

/**
 * Keyset pagination helper.
 *
 * Callers fetch `limit + 1` rows; this trims the extra row and derives
 * `hasMore` from its presence — one query, no `COUNT(*)`, and no risk of the
 * duplicate/skipped rows that `OFFSET` produces when the underlying list
 * changes between pages.
 */
export function buildCursorPage<TRow, TItem>(
  rows: TRow[],
  limit: number,
  map: (row: TRow) => TItem,
  encodeCursor: (row: TRow) => string,
): CursorPaginated<TItem> {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return new CursorPaginated(page.map(map), {
    limit,
    count: page.length,
    hasMore,
    nextCursor: hasMore && last ? encodeCursor(last) : null,
  });
}

export function buildOffsetPage<TRow, TItem>(
  rows: TRow[],
  total: number,
  page: number,
  limit: number,
  map: (row: TRow) => TItem,
): OffsetPaginated<TItem> {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return new OffsetPaginated(rows.map(map), {
    page,
    limit,
    total,
    totalPages,
    hasMore: page < totalPages,
  });
}
