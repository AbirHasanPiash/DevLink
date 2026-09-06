import { z } from 'zod';

/**
 * Every DevLink response — success or failure — is wrapped in one of the two
 * envelopes below. The shape is enforced centrally by a Nest interceptor
 * (success) and exception filter (error), so controllers only ever return their
 * payload and the envelope can never drift between endpoints.
 */

export const ResponseMetaSchema = z.object({
  requestId: z.string().meta({
    description: 'Correlation id, also returned as the `x-request-id` response header',
    example: '01JMV5R4H0Z4W3Q7C2S6N8K1TQ',
  }),
  timestamp: z.string().meta({ description: 'Server time the response was produced' }),
});
export type ResponseMeta = z.infer<typeof ResponseMetaSchema>;

/** Cursor (keyset) pagination — used for feeds where rows shift under the reader. */
export const CursorPageMetaSchema = z.object({
  limit: z.number().int().meta({ description: 'Page size that was applied' }),
  count: z.number().int().meta({ description: 'Number of items in this page' }),
  hasMore: z.boolean().meta({ description: 'Whether another page exists' }),
  nextCursor: z
    .string()
    .nullable()
    .meta({ description: 'Opaque cursor to pass as `cursor` for the next page', example: null }),
});
export type CursorPageMeta = z.infer<typeof CursorPageMetaSchema>;

/** Offset pagination — used where a stable total matters (directories, search). */
export const OffsetPageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
  hasMore: z.boolean(),
});
export type OffsetPageMeta = z.infer<typeof OffsetPageMetaSchema>;

export const ApiErrorItemSchema = z.object({
  field: z
    .string()
    .nullable()
    .meta({ description: 'Dot-path of the offending field, or null', example: 'body.title' }),
  code: z.string().meta({ description: 'Machine-readable error code', example: 'too_small' }),
  message: z.string().meta({ description: 'Human-readable explanation' }),
});
export type ApiErrorItem = z.infer<typeof ApiErrorItemSchema>;

/**
 * Stable, machine-readable error codes. Clients branch on these rather than on
 * HTTP status or message text.
 */
export const ApiErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  REFRESH_TOKEN_INVALID: 'REFRESH_TOKEN_INVALID',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  INTERNAL: 'INTERNAL',
} as const;
export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

export const ApiErrorSchema = z.object({
  success: z.literal(false),
  statusCode: z.number().int().meta({ example: 400 }),
  code: z
    .string()
    .meta({ description: 'Stable error code', example: ApiErrorCode.VALIDATION_FAILED }),
  message: z.string().meta({ description: 'Human-readable error', example: 'Validation failed' }),
  errors: z.array(ApiErrorItemSchema).meta({ description: 'Field-level details (may be empty)' }),
  meta: ResponseMetaSchema.extend({
    path: z.string().meta({ example: '/api/v1/posts' }),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** Generic success envelope. `meta` carries pagination when the payload is a list. */
export type ApiSuccess<TData, TMeta extends object = Record<string, never>> = {
  success: true;
  data: TData;
  message?: string;
  meta: ResponseMeta & TMeta;
};

export type ApiResponse<TData, TMeta extends object = Record<string, never>> =
  ApiSuccess<TData, TMeta> | ApiError;

/** Builds the zod schema for `{ success, data, message?, meta }` around a payload. */
export const apiSuccessSchema = <T extends z.ZodType>(data: T) =>
  z.object({
    success: z.literal(true),
    data,
    message: z.string().optional(),
    meta: ResponseMetaSchema,
  });

export const apiCursorListSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    success: z.literal(true),
    data: z.array(item),
    message: z.string().optional(),
    meta: ResponseMetaSchema.extend({ pagination: CursorPageMetaSchema }),
  });

export const apiOffsetListSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    success: z.literal(true),
    data: z.array(item),
    message: z.string().optional(),
    meta: ResponseMetaSchema.extend({ pagination: OffsetPageMetaSchema }),
  });

/** Convenience aliases for the two paginated payload shapes. */
export type CursorPage<T> = ApiSuccess<T[], { pagination: CursorPageMeta }>;
export type OffsetPage<T> = ApiSuccess<T[], { pagination: OffsetPageMeta }>;
