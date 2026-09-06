'use client';

import type { CursorPageMeta, PostQuery, PostSummary } from '@devlink/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { FileQuestion, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { PostCard } from '@/components/post/post-card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FeedSkeleton } from '@/components/ui/skeleton';
import { endpoints } from '@/lib/api/endpoints';
import { queryKeys } from '@/lib/api/query-keys';

interface PostFeedProps {
  query: Partial<PostQuery>;
  /** First page rendered on the server, so the feed paints with content. */
  initialData?: { items: PostSummary[]; pagination: CursorPageMeta };
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  showRank?: boolean;
}

/**
 * The infinite feed.
 *
 * Pages are keyset-based: we hand back the cursor the API gave us and never
 * compute one ourselves, which is what makes "load more" correct even while
 * votes are reshuffling the ranking underneath the reader.
 */
export function PostFeed({
  query,
  initialData,
  emptyTitle = 'No posts here yet',
  emptyDescription = 'When someone publishes, it will show up right here.',
  emptyAction,
  showRank = false,
}: PostFeedProps) {
  const feed = useInfiniteQuery({
    queryKey: queryKeys.posts.list(query),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const response = await endpoints.posts.list({ ...query, cursor: pageParam });
      return { items: response.data, pagination: response.meta.pagination };
    },
    getNextPageParam: (lastPage) => lastPage.pagination.nextCursor ?? undefined,
    initialData: initialData ? { pages: [initialData], pageParams: [undefined] } : undefined,
  });

  const sentinel = useRef<HTMLDivElement>(null);

  // Load the next page as the sentinel approaches the viewport. The button
  // below stays in the DOM as the accessible, no-JS-observer fallback.
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !feed.hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !feed.isFetchingNextPage) {
          void feed.fetchNextPage();
        }
      },
      { rootMargin: '600px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [feed]);

  if (feed.isPending) return <FeedSkeleton />;

  if (feed.isError) {
    return <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />;
  }

  const posts = feed.data.pages.flatMap((page) => page.items);

  if (posts.length === 0) {
    return (
      <EmptyState
        icon={<FileQuestion />}
        title={emptyTitle}
        description={emptyDescription}
        action={
          emptyAction ?? (
            <Button asChild size="sm">
              <Link href="/posts/new">Write the first one</Link>
            </Button>
          )
        }
      />
    );
  }

  return (
    <>
      <ul className="list-none">
        {posts.map((post, index) => (
          <li key={post.id} className="animate-fade-up">
            <PostCard post={post} rank={showRank ? index + 1 : undefined} />
          </li>
        ))}
      </ul>

      <div ref={sentinel} aria-hidden className="h-px" />

      <div className="flex justify-center py-8">
        {feed.hasNextPage ? (
          <Button
            variant="secondary"
            size="sm"
            loading={feed.isFetchingNextPage}
            onClick={() => void feed.fetchNextPage()}
          >
            {feed.isFetchingNextPage ? 'Loading' : 'Load more posts'}
          </Button>
        ) : (
          <p className="flex items-center gap-2 text-sm text-ink-subtle">
            {feed.isFetching && !feed.isFetchingNextPage && (
              <Loader2 className="size-3.5 animate-spin" />
            )}
            You have reached the end.
          </p>
        )}
      </div>
    </>
  );
}
