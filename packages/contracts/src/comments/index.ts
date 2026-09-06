import { z } from 'zod';
import { CursorQuerySchema } from '../common/pagination';
import { IdSchema } from '../common/primitives';
import { DeveloperSummarySchema } from '../developers';
import { COMMENT_SORTS } from '../ranking';
import { ReactionCountsSchema, ReactionTypeSchema } from '../reactions';

export const COMMENT_BODY_MIN = 2;
export const COMMENT_BODY_MAX = 4000;

/**
 * How deep a reply chain may go. Threads deeper than this are still reachable —
 * the UI renders a "continue this thread" link — but new replies must attach at
 * or above the limit, which keeps the tree renderable on a phone.
 */
export const MAX_COMMENT_DEPTH = 5;

/** Number of replies eagerly returned with each top-level comment. */
export const REPLY_PREVIEW_COUNT = 3;

export const CommentBodySchema = z
  .string()
  .trim()
  .min(COMMENT_BODY_MIN, 'Comment is too short')
  .max(COMMENT_BODY_MAX, `Comment must be at most ${COMMENT_BODY_MAX} characters`)
  .meta({
    description: 'Markdown (GitHub-flavoured), rendered sanitised',
    example: 'Great write-up!',
  });

export const CreateCommentSchema = z.object({
  body: CommentBodySchema,
  parentId: IdSchema.nullish().meta({
    description: 'Comment being replied to. Omit for a top-level comment.',
  }),
});
export type CreateCommentInput = z.infer<typeof CreateCommentSchema>;

export const UpdateCommentSchema = z.object({ body: CommentBodySchema });
export type UpdateCommentInput = z.infer<typeof UpdateCommentSchema>;

export interface Comment {
  id: string;
  postId: string;
  postSlug: string;
  parentId: string | null;
  depth: number;
  /** `null` when the comment was deleted but still has replies hanging off it. */
  author: z.infer<typeof DeveloperSummarySchema> | null;
  body: string;
  reactions: z.infer<typeof ReactionCountsSchema>;
  score: number;
  replyCount: number;
  viewerReaction: z.infer<typeof ReactionTypeSchema> | null;
  isAuthor: boolean;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  /** Eagerly-loaded replies (first {@link REPLY_PREVIEW_COUNT} for top-level comments). */
  replies: Comment[];
  /** Replies that exist but were not included in `replies`. */
  hiddenReplyCount: number;
}

const CommentBaseSchema = z.object({
  id: IdSchema,
  postId: IdSchema,
  postSlug: z.string(),
  parentId: IdSchema.nullable(),
  depth: z.number().int(),
  author: DeveloperSummarySchema.nullable(),
  body: z.string(),
  reactions: ReactionCountsSchema,
  score: z.number().int(),
  replyCount: z.number().int(),
  viewerReaction: ReactionTypeSchema.nullable(),
  isAuthor: z.boolean(),
  isEdited: z.boolean(),
  isDeleted: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  hiddenReplyCount: z.number().int(),
});

/** Recursive schema: a comment carries a (bounded) tree of replies. */
export const CommentSchema: z.ZodType<Comment> = CommentBaseSchema.extend({
  replies: z.lazy(() => z.array(CommentSchema)),
});

export const CommentQuerySchema = CursorQuerySchema.extend({
  sort: z.enum(COMMENT_SORTS).default('best').meta({
    description: 'best = highest score first · new = newest first · old = oldest first',
  }),
});
export type CommentQuery = z.infer<typeof CommentQuerySchema>;

export const ReplyQuerySchema = CursorQuerySchema;
export type ReplyQuery = z.infer<typeof ReplyQuerySchema>;
