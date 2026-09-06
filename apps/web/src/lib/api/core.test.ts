import { describe, expect, it } from 'vitest';
import { buildUrl } from './core';

const BASE = 'http://localhost:4000/api/v1';

describe('buildUrl', () => {
  it('joins the base and path', () => {
    expect(buildUrl(BASE, '/posts')).toBe(`${BASE}/posts`);
  });

  it('tolerates a trailing slash on the base', () => {
    expect(buildUrl(`${BASE}/`, '/posts')).toBe(`${BASE}/posts`);
  });

  it('serialises query params', () => {
    expect(buildUrl(BASE, '/posts', { sort: 'top', limit: 20 })).toBe(
      `${BASE}/posts?sort=top&limit=20`,
    );
  });

  it('drops undefined, null and empty values instead of sending "undefined"', () => {
    expect(buildUrl(BASE, '/posts', { sort: 'hot', tag: undefined, q: '', author: null })).toBe(
      `${BASE}/posts?sort=hot`,
    );
  });

  it('encodes values that would otherwise break the query string', () => {
    expect(buildUrl(BASE, '/posts', { q: 'keyset & offset' })).toBe(
      `${BASE}/posts?q=keyset+%26+offset`,
    );
  });

  it('keeps booleans as booleans, not as "on"', () => {
    expect(buildUrl(BASE, '/developers', { availableForWork: true })).toBe(
      `${BASE}/developers?availableForWork=true`,
    );
  });
});
