import type { Comment, CursorPageMeta, PostDetail } from '@devlink/contracts';
import { Clock, MessageSquare } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CommentThread } from '@/components/comment/comment-thread';
import { Markdown } from '@/components/post/markdown';
import { PostActions } from '@/components/post/post-actions';
import { PostReactions } from '@/components/post/post-reactions';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { CommentSkeleton, Skeleton } from '@/components/ui/skeleton';
import { serverFetch, serverFetchOrNull } from '@/lib/api/server';
import { compactNumber, fullDate, timeAgo } from '@/lib/utils/format';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = await serverFetchOrNull<PostDetail>(`/posts/${encodeURIComponent(slug)}`);
  if (!post) return { title: 'Post not found' };

  return {
    title: post.data.title,
    description: post.data.excerpt,
    authors: [{ name: post.data.author.name }],
    openGraph: {
      type: 'article',
      title: post.data.title,
      description: post.data.excerpt,
      publishedTime: post.data.createdAt,
      authors: [post.data.author.name],
      tags: post.data.tags.map((tag) => tag.name),
    },
  };
}

export default async function PostPage({ params }: Params) {
  const { slug } = await params;
  const post = await serverFetchOrNull<PostDetail>(`/posts/${encodeURIComponent(slug)}`);
  if (!post) notFound();

  const { data } = post;

  return (
    <div className="container-page max-w-3xl pt-6">
      <article>
        <header className="mb-6">
          {data.tags.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {data.tags.map((tag) => (
                <Link key={tag.slug} href={`/tags/${tag.slug}`}>
                  <Badge variant="accent" size="sm" className="transition-opacity hover:opacity-80">
                    {tag.name}
                  </Badge>
                </Link>
              ))}
            </div>
          )}

          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance text-ink sm:text-[1.75rem]">
            {data.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link
              href={`/developers/${data.author.username}`}
              className="group flex items-center gap-2.5"
            >
              <Avatar
                name={data.author.name}
                username={data.author.username}
                src={data.author.avatarUrl}
                size="md"
              />
              <span>
                <span className="block text-sm font-medium text-ink group-hover:text-accent">
                  {data.author.name}
                </span>
                {data.author.headline && (
                  <span className="block max-w-xs truncate text-xs text-ink-subtle">
                    {data.author.headline}
                  </span>
                )}
              </span>
            </Link>

            <span className="hidden h-8 w-px bg-hairline sm:block" aria-hidden />

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.8125rem] text-ink-subtle">
              <time dateTime={data.createdAt} title={fullDate(data.createdAt)}>
                {timeAgo(data.createdAt)}
              </time>
              {data.isEdited && <span>· edited</span>}
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                {data.readingMinutes} min read
              </span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="size-3.5" />
                {compactNumber(data.commentCount)}
              </span>
            </div>

            <div className="ml-auto">
              <PostActions post={data} />
            </div>
          </div>
        </header>

        <Markdown className="prose-lg">{data.body}</Markdown>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-5">
          <PostReactions post={data} />
          <p className="text-sm text-ink-subtle">
            Score <span className="font-medium text-ink tabular-nums">{data.score}</span>
            <span className="mx-1.5" aria-hidden>
              ·
            </span>
            <span title="(likes − dislikes) + comments × 2">
              {data.reactions.likes} up, {data.reactions.dislikes} down, {data.commentCount}{' '}
              comments
            </span>
          </p>
        </footer>
      </article>

      <hr className="my-8 border-hairline" />

      {/*
        The discussion is a second round trip, so it streams in behind its own
        boundary — the post itself is readable immediately. The boundary is
        deliberately inside the page: a route-level `loading.tsx` would flush
        (and commit HTTP 200) before `notFound()` above could run.
      */}
      <Suspense fallback={<CommentThreadSkeleton />}>
        <PostComments slug={slug} commentCount={data.commentCount} />
      </Suspense>
    </div>
  );
}

/** Loads the first page of the discussion. Rendered inside a Suspense boundary. */
async function PostComments({ slug, commentCount }: { slug: string; commentCount: number }) {
  const comments = await serverFetch<Comment[], { pagination: CursorPageMeta }>(
    `/posts/${encodeURIComponent(slug)}/comments`,
    { query: { sort: 'best', limit: 20 } },
  );

  return (
    <CommentThread
      postIdOrSlug={slug}
      commentCount={commentCount}
      initialComments={{
        items: comments.data,
        nextCursor: comments.meta.pagination.nextCursor,
      }}
    />
  );
}

function CommentThreadSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="mb-5 h-5 w-32" />
      <Skeleton className="mb-6 h-28 rounded-xl" />
      <CommentSkeleton />
      <CommentSkeleton />
      <CommentSkeleton />
    </div>
  );
}
