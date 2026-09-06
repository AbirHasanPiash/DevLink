'use client';

import type { PostDetail } from '@devlink/contracts';
import { endpoints } from '@/lib/api/endpoints';
import { queryKeys } from '@/lib/api/query-keys';
import { ReactionBar } from './reaction-bar';

/** Thin client boundary so the post page itself stays a server component. */
export function PostReactions({ post }: { post: PostDetail }) {
  return (
    <ReactionBar
      reactions={post.reactions}
      viewerReaction={post.viewerReaction}
      onSet={async (type) => (await endpoints.posts.setReaction(post.id, type)).data}
      onClear={async () => (await endpoints.posts.clearReaction(post.id)).data}
      invalidate={[queryKeys.posts.detail(post.slug), queryKeys.posts.lists()]}
    />
  );
}
