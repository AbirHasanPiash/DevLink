'use client';

import type { PostSummary } from '@devlink/contracts';
import { Clock, Flame, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { endpoints } from '@/lib/api/endpoints';
import { queryKeys } from '@/lib/api/query-keys';
import { cn } from '@/lib/utils/cn';
import { compactNumber, timeAgo } from '@/lib/utils/format';
import { ReactionBar } from './reaction-bar';

/**
 * A feed row.
 *
 * The whole card is one large click target for the post, with the interactive
 * controls (author, tags, reactions) layered above it — so the common action is
 * effortless without trapping the nested links.
 */
export function PostCard({ post, rank }: { post: PostSummary; rank?: number }) {
  return (
    <article className="group relative border-b border-hairline transition-colors hover:bg-surface-sunken/40">
      <div className="px-4 py-5 sm:px-5">
        <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-ink-subtle">
          {rank !== undefined && (
            <span className="mr-0.5 font-mono text-xs text-ink-subtle/70 tabular-nums">{rank}</span>
          )}
          <Link
            href={`/developers/${post.author.username}`}
            className="relative z-10 flex items-center gap-1.5 font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <Avatar
              name={post.author.name}
              username={post.author.username}
              src={post.author.avatarUrl}
              size="xs"
            />
            {post.author.name}
          </Link>
          <span aria-hidden>·</span>
          <time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>
            {timeAgo(post.createdAt)}
          </time>
          {post.isEdited && (
            <>
              <span aria-hidden>·</span>
              <span>edited</span>
            </>
          )}
          {post.score >= 20 && (
            <Badge variant="hot" size="sm" className="ml-0.5">
              <Flame />
              {compactNumber(post.score)}
            </Badge>
          )}
        </div>

        <h2 className="text-[1.0625rem] leading-snug font-semibold tracking-tight text-balance text-ink sm:text-lg">
          <Link href={`/posts/${post.slug}`} className="before:absolute before:inset-0">
            {post.title}
          </Link>
        </h2>

        <p className="mt-1.5 line-clamp-2 text-[0.9375rem] leading-relaxed text-ink-muted">
          {post.excerpt}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <ReactionBar
            reactions={post.reactions}
            viewerReaction={post.viewerReaction}
            onSet={async (type) => (await endpoints.posts.setReaction(post.id, type)).data}
            onClear={async () => (await endpoints.posts.clearReaction(post.id)).data}
            invalidate={[queryKeys.posts.lists()]}
            size="sm"
            className="relative z-10"
          />

          <Link
            href={`/posts/${post.slug}#comments`}
            className="relative z-10 inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[0.8125rem] font-medium text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-ink"
          >
            <MessageSquare className="size-3.5" />
            <span className="tabular-nums">{compactNumber(post.commentCount)}</span>
            <span className="sr-only">comments</span>
          </Link>

          <span className="inline-flex h-7 items-center gap-1.5 px-1 text-[0.8125rem] text-ink-subtle">
            <Clock className="size-3.5" />
            {post.readingMinutes} min
          </span>

          {post.tags.length > 0 && (
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {post.tags.map((tag) => (
                <Link key={tag.slug} href={`/tags/${tag.slug}`} className="relative z-10">
                  <Badge
                    size="sm"
                    className="transition-colors hover:border-accent/30 hover:bg-accent-soft hover:text-accent"
                  >
                    {tag.name}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function PostCardCompact({ post, className }: { post: PostSummary; className?: string }) {
  return (
    <Link
      href={`/posts/${post.slug}`}
      className={cn(
        'group flex flex-col gap-1 rounded-lg px-2.5 py-2 transition-colors hover:bg-surface-sunken',
        className,
      )}
    >
      <span className="line-clamp-2 text-[0.8125rem] leading-snug font-medium text-ink">
        {post.title}
      </span>
      <span className="text-xs text-ink-subtle">
        {compactNumber(post.score)} pts · {compactNumber(post.commentCount)} comments
      </span>
    </Link>
  );
}
