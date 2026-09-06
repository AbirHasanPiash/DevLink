import { buildCursorPage, buildOffsetPage, CursorPaginated, OffsetPaginated } from './pagination';

interface Row {
  id: string;
  value: number;
}

const rows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: `id-${i}`, value: i }));

describe('buildCursorPage', () => {
  it('trims the look-ahead row and reports hasMore', () => {
    // The caller fetched limit + 1 rows.
    const page = buildCursorPage(
      rows(6),
      5,
      (row) => row.id,
      (row) => `c:${row.id}`,
    );

    expect(page).toBeInstanceOf(CursorPaginated);
    expect(page.items).toHaveLength(5);
    expect(page.pagination.hasMore).toBe(true);
    expect(page.pagination.count).toBe(5);
    // The cursor points at the last *returned* row, not the look-ahead row.
    expect(page.pagination.nextCursor).toBe('c:id-4');
  });

  it('reports the end of the list when fewer rows come back', () => {
    const page = buildCursorPage(
      rows(3),
      5,
      (row) => row.id,
      (row) => `c:${row.id}`,
    );

    expect(page.items).toHaveLength(3);
    expect(page.pagination.hasMore).toBe(false);
    expect(page.pagination.nextCursor).toBeNull();
  });

  it('handles an empty result without producing a cursor', () => {
    const page = buildCursorPage(
      [],
      5,
      (row: Row) => row.id,
      (row) => `c:${row.id}`,
    );

    expect(page.items).toEqual([]);
    expect(page.pagination).toEqual({ limit: 5, count: 0, hasMore: false, nextCursor: null });
  });

  it('handles an exactly-full page as the end of the list', () => {
    const page = buildCursorPage(
      rows(5),
      5,
      (row) => row.id,
      (row) => `c:${row.id}`,
    );
    expect(page.pagination.hasMore).toBe(false);
  });
});

describe('buildOffsetPage', () => {
  it('derives totalPages and hasMore from the total', () => {
    const page = buildOffsetPage(rows(20), 137, 1, 20, (row) => row.id);

    expect(page).toBeInstanceOf(OffsetPaginated);
    expect(page.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 137,
      totalPages: 7,
      hasMore: true,
    });
  });

  it('marks the final page as complete', () => {
    const page = buildOffsetPage(rows(17), 137, 7, 20, (row) => row.id);
    expect(page.pagination.hasMore).toBe(false);
  });

  it('reports one page when there is nothing at all, never zero', () => {
    const page = buildOffsetPage([], 0, 1, 20, (row: Row) => row.id);
    expect(page.pagination.totalPages).toBe(1);
    expect(page.pagination.hasMore).toBe(false);
  });
});
