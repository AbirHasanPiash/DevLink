import type { PostDetail, PostSummary, ReactionType } from '@devlink/contracts';
import type { Post, PostTag, Tag, User } from '../generated/prisma/client';

/** The exact selection every post query makes — one shape, one mapper. */
export const POST_INCLUDE = {
  author: {
    select: { id: true, username: true, name: true, headline: true, avatarUrl: true },
  },
  tags: { include: { tag: { select: { slug: true, name: true } } } },
} as const;

export type PostRow = Post & {
  author: Pick<User, 'id' | 'username' | 'name' | 'headline' | 'avatarUrl'>;
  tags: (Pick<PostTag, 'postId' | 'tagId'> & { tag: Pick<Tag, 'slug' | 'name'> })[];
};

export interface ViewerContext {
  /** `undefined` for anonymous callers. */
  userId?: string;
  /** postId → the viewer's reaction, preloaded in one query per page. */
  reactions?: ReadonlyMap<string, ReactionType>;
}

function toSummary(row: PostRow, viewer: ViewerContext): PostSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    readingMinutes: row.readingMinutes,
    author: {
      id: row.author.id,
      username: row.author.username,
      name: row.author.name,
      headline: row.author.headline,
      avatarUrl: row.author.avatarUrl,
    },
    tags: row.tags.map((link) => ({ slug: link.tag.slug, name: link.tag.name })),
    reactions: { likes: row.likeCount, dislikes: row.dislikeCount },
    commentCount: row.commentCount,
    score: row.score,
    hotScore: row.hotScore,
    viewerReaction: viewer.reactions?.get(row.id) ?? null,
    isAuthor: viewer.userId === row.authorId,
    isEdited: row.isEdited,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const toPostSummary = toSummary;

export function toPostDetail(row: PostRow, viewer: ViewerContext): PostDetail {
  return { ...toSummary(row, viewer), body: row.body };
}
