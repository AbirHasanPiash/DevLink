import type { DeveloperQuery, PostQuery } from '@devlink/contracts';

/**
 * A single hierarchy of query keys.
 *
 * Keys nest from general to specific, so one invalidation can target exactly
 * the right slice: `queryKeys.posts.all` clears every feed, while
 * `queryKeys.posts.detail(slug)` clears one post.
 */
export const queryKeys = {
  session: ['session'] as const,

  posts: {
    all: ['posts'] as const,
    lists: () => [...queryKeys.posts.all, 'list'] as const,
    list: (query: Partial<PostQuery>) => [...queryKeys.posts.lists(), query] as const,
    details: () => [...queryKeys.posts.all, 'detail'] as const,
    detail: (idOrSlug: string) => [...queryKeys.posts.details(), idOrSlug] as const,
  },

  comments: {
    all: ['comments'] as const,
    forPost: (postIdOrSlug: string, sort: string) =>
      [...queryKeys.comments.all, postIdOrSlug, sort] as const,
    replies: (commentId: string) => [...queryKeys.comments.all, 'replies', commentId] as const,
  },

  developers: {
    all: ['developers'] as const,
    list: (query: Partial<DeveloperQuery>) => [...queryKeys.developers.all, 'list', query] as const,
    detail: (username: string) => [...queryKeys.developers.all, 'detail', username] as const,
    me: () => [...queryKeys.developers.all, 'me'] as const,
    skills: () => [...queryKeys.developers.all, 'me', 'skills'] as const,
    experiences: () => [...queryKeys.developers.all, 'me', 'experiences'] as const,
    posts: (username: string) => [...queryKeys.developers.all, username, 'posts'] as const,
  },

  tags: {
    all: ['tags'] as const,
    list: (query: string | undefined) => [...queryKeys.tags.all, 'list', query ?? ''] as const,
  },
} as const;
