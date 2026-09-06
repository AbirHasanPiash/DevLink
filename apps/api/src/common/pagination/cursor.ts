import { ApiException } from '../exceptions/api.exception';

/**
 * Opaque keyset cursors.
 *
 * A cursor is the sort key of the last row on the page, base64url-encoded so it
 * reads as an opaque token and clients are not tempted to construct one. It is
 * deliberately *not* signed: it contains no private data, and a forged cursor
 * can only move the reader to a different position in a public list.
 */
export type CursorPayload = Record<string, string | number>;

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor<T>(
  cursor: string | undefined,
  validate: (value: CursorPayload) => T | null,
): T | undefined {
  if (!cursor) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw ApiException.badRequest('Malformed pagination cursor', [
      { field: 'cursor', code: 'invalid_cursor', message: 'Cursor is not a valid token' },
    ]);
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw ApiException.badRequest('Malformed pagination cursor', [
      { field: 'cursor', code: 'invalid_cursor', message: 'Cursor is not a valid token' },
    ]);
  }

  const result = validate(parsed as CursorPayload);
  if (!result) {
    throw ApiException.badRequest('Pagination cursor does not match the requested sort order', [
      {
        field: 'cursor',
        code: 'cursor_sort_mismatch',
        message: 'Restart pagination without a cursor after changing `sort`',
      },
    ]);
  }
  return result;
}

/** Narrowing helpers used by the per-sort cursor validators. */
export const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= 64 ? value : null;
