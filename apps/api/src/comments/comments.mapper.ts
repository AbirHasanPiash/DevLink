import type { Comment as CommentContract, ReactionType } from '@devlink/contracts';
import type { Comment, Post, User } from '../generated/prisma/client';

export const COMMENT_INCLUDE = {
  author: { select: { id: true, username: true, name: true, headline: true, avatarUrl: true } },
  post: { select: { slug: true } },
} as const;

export type CommentRow = Comment & {
  author: Pick<User, 'id' | 'username' | 'name' | 'headline' | 'avatarUrl'>;
  post: Pick<Post, 'slug'>;
};

export interface CommentViewer {
  userId?: string;
  reactions?: ReadonlyMap<string, ReactionType>;
}

/**
 * A deleted comment keeps its position in the thread so replies stay readable,
 * but neither its text nor its author is returned — the tombstone is all the
 * client gets.
 */
export function toComment(
  row: CommentRow,
  viewer: CommentViewer,
  replies: CommentContract[] = [],
): CommentContract {
  const isDeleted = row.deletedAt !== null;

  return {
    id: row.id,
    postId: row.postId,
    postSlug: row.post.slug,
    parentId: row.parentId,
    depth: row.depth,
    author: isDeleted
      ? null
      : {
          id: row.author.id,
          username: row.author.username,
          name: row.author.name,
          headline: row.author.headline,
          avatarUrl: row.author.avatarUrl,
        },
    body: isDeleted ? '' : row.body,
    reactions: { likes: row.likeCount, dislikes: row.dislikeCount },
    score: row.score,
    replyCount: row.replyCount,
    viewerReaction: isDeleted ? null : (viewer.reactions?.get(row.id) ?? null),
    isAuthor: !isDeleted && viewer.userId === row.authorId,
    isEdited: row.isEdited,
    isDeleted,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    replies,
    hiddenReplyCount: Math.max(0, row.replyCount - replies.length),
  };
}
