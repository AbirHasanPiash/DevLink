import { randomBytes } from 'node:crypto';

const MAX_SLUG_BASE_LENGTH = 72;

/** `"Shipping NestJS at scale!"` → `"shipping-nestjs-at-scale"` */
export function slugify(input: string, maxLength = MAX_SLUG_BASE_LENGTH): string {
  const base = input
    .normalize('NFKD')
    // Strip combining marks so "Café" becomes "cafe" rather than "caf".
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (base.length <= maxLength) return base;

  const clipped = base.slice(0, maxLength);
  const lastHyphen = clipped.lastIndexOf('-');
  return (lastHyphen > maxLength * 0.5 ? clipped.slice(0, lastHyphen) : clipped).replace(/-+$/, '');
}

/**
 * Post slugs get a short random suffix.
 *
 * Two posts may legitimately share a title, and retrying on unique-constraint
 * violations would be a race waiting to happen; 6 base-36 characters (~2 billion
 * values) makes a collision within one title effectively impossible while
 * keeping the URL readable.
 */
export function buildPostSlug(title: string): string {
  const base = slugify(title) || 'post';
  const suffix = randomBytes(4).readUInt32BE(0).toString(36).padStart(6, '0').slice(-6);
  return `${base}-${suffix}`;
}

/** True when the value looks like a UUID rather than a slug. */
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
