import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../exceptions/api.exception';
import { asNumber, asString, decodeCursor, encodeCursor } from './cursor';

const identity = (value: Record<string, string | number>) => value;

describe('cursor encoding', () => {
  it('round-trips a payload', () => {
    const payload = { s: 'hot', v: 1873.96, id: 'abc' };
    expect(decodeCursor(encodeCursor(payload), identity)).toEqual(payload);
  });

  it('produces a URL-safe token with no padding', () => {
    const cursor = encodeCursor({ s: 'top', v: -1, id: '01a0688a-0d2b-7155-81d4-1fe047dd0a8e' });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('returns undefined when no cursor is supplied', () => {
    expect(decodeCursor(undefined, identity)).toBeUndefined();
  });

  it('rejects a cursor that is not valid base64 JSON', () => {
    expect(() => decodeCursor('!!!not-base64!!!', identity)).toThrow(ApiException);
  });

  it('rejects a JSON array or scalar masquerading as a cursor', () => {
    const arrayCursor = Buffer.from('[1,2,3]').toString('base64url');
    const scalarCursor = Buffer.from('"nope"').toString('base64url');

    expect(() => decodeCursor(arrayCursor, identity)).toThrow(/Malformed pagination cursor/);
    expect(() => decodeCursor(scalarCursor, identity)).toThrow(/Malformed pagination cursor/);
  });

  it('reports a 400 with a machine-readable field, not a 500', () => {
    try {
      decodeCursor('%%%', identity);
      fail('expected decodeCursor to throw');
    } catch (error) {
      const api = error as ApiException;
      expect(api.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(api.errors[0]?.field).toBe('cursor');
    }
  });

  it('rejects a well-formed cursor the validator refuses (wrong sort)', () => {
    const cursor = encodeCursor({ s: 'hot', v: 1, id: 'x' });
    expect(() => decodeCursor(cursor, () => null)).toThrow(/does not match the requested sort/);
  });
});

describe('cursor value guards', () => {
  it('accepts finite numbers only', () => {
    expect(asNumber(4.2)).toBe(4.2);
    expect(asNumber(Number.NaN)).toBeNull();
    expect(asNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(asNumber('4')).toBeNull();
  });

  it('accepts short non-empty strings only', () => {
    expect(asString('abc')).toBe('abc');
    expect(asString('')).toBeNull();
    expect(asString('x'.repeat(65))).toBeNull();
    expect(asString(42)).toBeNull();
  });
});
