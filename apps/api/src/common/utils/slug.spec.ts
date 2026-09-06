import { buildPostSlug, isUuid, slugify } from './slug';

describe('slugify', () => {
  it('lower-cases and hyphenates', () => {
    expect(slugify('Shipping NestJS At Scale')).toBe('shipping-nestjs-at-scale');
  });

  it('folds diacritics instead of dropping the letters', () => {
    expect(slugify('Café déjà vu')).toBe('cafe-deja-vu');
  });

  it('collapses punctuation runs and trims stray hyphens', () => {
    expect(slugify('  ...Hello,   World!!! ')).toBe('hello-world');
  });

  it('drops characters with no ASCII equivalent rather than mangling them', () => {
    expect(slugify('日本語 post')).toBe('post');
  });

  it('truncates long titles on a hyphen boundary', () => {
    const slug = slugify('the quick brown fox jumps over the lazy dog again and again', 30);
    expect(slug.length).toBeLessThanOrEqual(30);
    expect(slug.endsWith('-')).toBe(false);
    expect(slug.split('-').at(-1)).not.toBe('');
  });

  it('returns an empty string when there is nothing sluggable', () => {
    expect(slugify('!!!')).toBe('');
  });
});

describe('buildPostSlug', () => {
  it('appends a 6-character suffix so identical titles never collide', () => {
    const a = buildPostSlug('Same title');
    const b = buildPostSlug('Same title');

    expect(a).not.toBe(b);
    expect(a).toMatch(/^same-title-[a-z0-9]{6}$/);
    expect(b).toMatch(/^same-title-[a-z0-9]{6}$/);
  });

  it('falls back to "post" when the title slugifies to nothing', () => {
    expect(buildPostSlug('!!!')).toMatch(/^post-[a-z0-9]{6}$/);
  });

  it('stays inside the database column limit', () => {
    expect(buildPostSlug('x'.repeat(140)).length).toBeLessThanOrEqual(180);
  });
});

describe('isUuid', () => {
  it.each([
    ['01a0688a-0d2b-7155-81d4-1fe047dd0a8e', true], // v7, as issued by the schema
    ['4f7c3d0e-2a5b-4b0f-9c3e-6b1d2f8a9c11', true], // v4
    ['not-a-uuid', false],
    ['why-keyset-pagination-9f2ac1', false],
    ['', false],
  ])('%s -> %s', (value, expected) => {
    expect(isUuid(value)).toBe(expected);
  });
});
