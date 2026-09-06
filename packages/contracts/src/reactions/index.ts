import { z } from 'zod';
import { IdSchema } from '../common/primitives';

export const REACTION_TYPES = ['LIKE', 'DISLIKE'] as const;
export const ReactionTypeSchema = z.enum(REACTION_TYPES).meta({
  description: 'Reaction kind',
  example: 'LIKE',
});
export type ReactionType = z.infer<typeof ReactionTypeSchema>;

export const REACTION_TARGETS = ['POST', 'COMMENT'] as const;
export const ReactionTargetSchema = z.enum(REACTION_TARGETS);
export type ReactionTarget = z.infer<typeof ReactionTargetSchema>;

export const SetReactionSchema = z.object({ type: ReactionTypeSchema });
export type SetReactionInput = z.infer<typeof SetReactionSchema>;

/** Reaction counts carried by every post and comment payload. */
export const ReactionCountsSchema = z
  .object({
    likes: z.number().int(),
    dislikes: z.number().int(),
  })
  .meta({ id: 'ReactionCounts' });
export type ReactionCounts = z.infer<typeof ReactionCountsSchema>;

/**
 * Returned by the reaction endpoints so the client can reconcile its optimistic
 * update against authoritative counts in a single round-trip.
 */
export const ReactionStateSchema = z.object({
  targetType: ReactionTargetSchema,
  targetId: IdSchema,
  /** `null` once the user removes their reaction. */
  viewerReaction: ReactionTypeSchema.nullable(),
  reactions: ReactionCountsSchema,
  score: z.number().int().meta({ description: 'Recomputed ranking score' }),
});
export type ReactionState = z.infer<typeof ReactionStateSchema>;
