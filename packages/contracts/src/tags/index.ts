import { z } from 'zod';
import { IdSchema } from '../common/primitives';

export const MAX_TAGS_PER_POST = 5;

/**
 * Tags are entered free-form and normalised server-side: lower-cased, spaces
 * and dots folded to hyphens. `nest js` and `Nest.js` therefore both land on
 * the canonical `nest-js` tag instead of creating near-duplicates.
 */
export const TagInputSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Tag cannot be empty')
  .max(30, 'Tags must be at most 30 characters')
  .transform((value) =>
    value
      .replace(/[\s._/]+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-{2,}/g, '-')
      .replace(/^-|-$/g, ''),
  )
  .refine((value) => value.length > 0, 'Tag must contain at least one letter or number')
  .meta({ description: 'Free-form tag; normalised to a slug', example: 'nestjs' });

export const TagListInputSchema = z
  .array(TagInputSchema)
  .max(MAX_TAGS_PER_POST, `A post can have at most ${MAX_TAGS_PER_POST} tags`)
  .transform((tags) => Array.from(new Set(tags)))
  .default([]);

export const TagSchema = z.object({
  id: IdSchema,
  slug: z.string(),
  name: z.string(),
  postCount: z.number().int(),
});
export type Tag = z.infer<typeof TagSchema>;

export const TagRefSchema = TagSchema.pick({ slug: true, name: true }).meta({ id: 'TagRef' });
export type TagRef = z.infer<typeof TagRefSchema>;

export const TagQuerySchema = z.object({
  q: z.string().trim().max(30).optional().meta({ description: 'Prefix match on tag name' }),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type TagQuery = z.infer<typeof TagQuerySchema>;
