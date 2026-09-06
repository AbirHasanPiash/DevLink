import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** Query params for keyset-paginated endpoints. */
export const CursorQuerySchema = z.object({
  cursor: z
    .string()
    .max(512)
    .optional()
    .meta({ description: 'Opaque cursor returned as `meta.pagination.nextCursor`' }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE)
    .meta({ description: `Page size (1-${MAX_PAGE_SIZE})`, example: DEFAULT_PAGE_SIZE }),
});
export type CursorQuery = z.infer<typeof CursorQuerySchema>;

/** Query params for offset-paginated endpoints. */
export const OffsetQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1).meta({ description: '1-based page number' }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE)
    .meta({ description: `Page size (1-${MAX_PAGE_SIZE})` }),
});
export type OffsetQuery = z.infer<typeof OffsetQuerySchema>;
