import { z } from 'zod';
import { CursorQuerySchema } from '../common/pagination';
import { IdSchema, OptionalText, UsernameSchema } from '../common/primitives';
import { DeveloperSummarySchema } from '../developers';
import { POST_SORTS } from '../ranking';
import { ReactionCountsSchema, ReactionTypeSchema } from '../reactions';
import { TagListInputSchema, TagRefSchema } from '../tags';

export const POST_TITLE_MIN = 8;
export const POST_TITLE_MAX = 140;
export const POST_BODY_MIN = 20;
export const POST_BODY_MAX = 40_000;

export const PostTitleSchema = z
  .string()
  .trim()
  .min(POST_TITLE_MIN, `Title must be at least ${POST_TITLE_MIN} characters`)
  .max(POST_TITLE_MAX, `Title must be at most ${POST_TITLE_MAX} characters`)
  .meta({ example: 'Cursor pagination beats OFFSET once your feed starts moving' });

export const PostBodySchema = z
  .string()
  .trim()
  .min(POST_BODY_MIN, `Body must be at least ${POST_BODY_MIN} characters`)
  .max(POST_BODY_MAX, 'Body must be at most 40,000 characters')
  .meta({ description: 'Markdown (GitHub-flavoured). Rendered sanitised on the client.' });

export const CreatePostSchema = z.object({
  title: PostTitleSchema,
  body: PostBodySchema,
  tags: TagListInputSchema,
});
export type CreatePostInput = z.infer<typeof CreatePostSchema>;

export const UpdatePostSchema = z
  .object({
    title: PostTitleSchema.optional(),
    body: PostBodySchema.optional(),
    tags: TagListInputSchema.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to update',
  });
export type UpdatePostInput = z.infer<typeof UpdatePostSchema>;

/** Fields shared by feed cards and the full post view. */
const PostBaseSchema = z.object({
  id: IdSchema,
  slug: z.string().meta({ example: 'cursor-pagination-beats-offset-9f2ac1' }),
  title: z.string(),
  excerpt: z.string().meta({ description: 'Plain-text preview derived from the markdown body' }),
  readingMinutes: z
    .number()
    .int()
    .meta({ description: 'Estimated read time at 220 wpm', example: 4 }),
  author: DeveloperSummarySchema,
  tags: z.array(TagRefSchema),
  reactions: ReactionCountsSchema,
  commentCount: z.number().int(),
  score: z.number().int().meta({ description: '(likes - dislikes) + comments × 2' }),
  hotScore: z.number().meta({ description: 'Ranking value used by the Hot feed' }),
  viewerReaction: ReactionTypeSchema.nullable().meta({
    description: "The authenticated caller's reaction, or null",
  }),
  isAuthor: z.boolean().meta({ description: 'Whether the caller owns this post' }),
  isEdited: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const PostSummarySchema = PostBaseSchema;
export type PostSummary = z.infer<typeof PostSummarySchema>;

export const PostDetailSchema = PostBaseSchema.extend({
  body: z.string().meta({ description: 'Full markdown body' }),
});
export type PostDetail = z.infer<typeof PostDetailSchema>;

export const PostQuerySchema = CursorQuerySchema.extend({
  sort: z.enum(POST_SORTS).default('hot').meta({ description: 'Feed ordering' }),
  tag: z
    .string()
    .trim()
    .toLowerCase()
    .max(30)
    .optional()
    .meta({ description: 'Only posts carrying this tag slug', example: 'nestjs' }),
  author: UsernameSchema.optional().meta({ description: 'Only posts by this developer' }),
  q: OptionalText(120).meta({
    description:
      'Full-text search over title and body (PostgreSQL `websearch_to_tsquery`). Results are ordered by relevance and paginated by offset.',
  }),
  /** Feed of posts the caller has reacted to — requires authentication. */
  liked: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});
export type PostQuery = z.infer<typeof PostQuerySchema>;

/** `/posts/:idOrSlug` accepts either identifier so links stay readable. */
export const PostIdentifierSchema = z.object({
  idOrSlug: z.string().trim().min(1).max(160),
});
