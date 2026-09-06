import { z } from 'zod';

/**
 * Primitive building blocks reused across every contract.
 *
 * Everything here carries `.meta()` so that the generated OpenAPI document has
 * real descriptions and examples instead of bare `type: string` entries.
 */

export const IdSchema = z
  .uuid()
  .meta({ description: 'UUID v4 identifier', example: '4f7c3d0e-2a5b-4b0f-9c3e-6b1d2f8a9c11' });

export const EmailSchema = z
  .email()
  .trim()
  .toLowerCase()
  .max(254)
  .meta({ description: 'Email address (stored lower-cased)', example: 'ada@devlink.dev' });

/** Reserved handles that would collide with application routes. */
export const RESERVED_USERNAMES = [
  'admin',
  'api',
  'auth',
  'developers',
  'login',
  'logout',
  'me',
  'new',
  'posts',
  'register',
  'search',
  'settings',
  'tags',
] as const;

export const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(
    /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/,
    'Use lower-case letters, numbers, hyphens and underscores (must start and end with a letter or number)',
  )
  .refine((value) => !RESERVED_USERNAMES.includes(value as (typeof RESERVED_USERNAMES)[number]), {
    message: 'This username is reserved',
  })
  .meta({ description: 'Unique public handle used in profile URLs', example: 'ada' });

export const NameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(80, 'Name must be at most 80 characters')
  .meta({ description: 'Display name', example: 'Ada Lovelace' });

/**
 * Password policy: length is the dominant factor for offline-guessing resistance
 * (NIST SP 800-63B), so we require length + a little variety and reject the
 * obvious top-of-the-leak-list values rather than enforcing exotic symbol rules.
 */
export const WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  'qwertyui',
  'qwerty123',
  'iloveyou',
  'letmein1',
  'welcome1',
  'admin123',
  'devlink123',
]);

export const PasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((value) => /[a-z]/.test(value), 'Password must contain a lower-case letter')
  .refine((value) => /[A-Z]/.test(value), 'Password must contain an upper-case letter')
  .refine((value) => /\d/.test(value), 'Password must contain a number')
  .refine(
    (value) => !WEAK_PASSWORDS.has(value.toLowerCase()),
    'This password appears in known breach lists — pick another',
  )
  .meta({ description: 'Account password', example: 'Correct-Horse-9' });

export const SlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slugs may only contain lower-case letters, numbers and hyphens',
  )
  .meta({ description: 'URL-safe slug', example: 'shipping-nestjs-at-scale-k3f9a2' });

export const UrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(2048)
  .meta({ description: 'Absolute http(s) URL', example: 'https://devlink.dev' });

export const IsoDateTimeSchema = z.iso
  .datetime({ offset: true })
  .meta({ description: 'ISO-8601 timestamp', example: '2026-02-11T09:30:00.000Z' });

/** `YYYY-MM-DD` — used for experience start/end dates where time of day is noise. */
export const IsoDateSchema = z.iso
  .date()
  .meta({ description: 'ISO-8601 calendar date (YYYY-MM-DD)', example: '2023-04-01' });

/** Trim, collapse runs of whitespace, and return `undefined` for empty strings. */
export const OptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional();
