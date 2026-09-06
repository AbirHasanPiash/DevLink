import type { CursorPageMeta, PostSort, PostSummary } from '@devlink/contracts';
import { POST_SORTS } from '@devlink/contracts';
import type { Metadata } from 'next';
import { PenSquare } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { FeedTabs } from '@/components/feed/feed-tabs';
import { FeedSidebar, FeedSidebarSkeleton } from '@/components/feed/feed-sidebar';
import { PostFeed } from '@/components/feed/post-feed';
import { Button } from '@/components/ui/button';
import { FeedSkeleton } from '@/components/ui/skeleton';
import { serverFetch } from '@/lib/api/server';

export const metadata: Metadata = {
  title: 'Feed',
  description: 'What developers are writing about right now.',
};

// Personalised (viewerReaction) and constantly reordered — never cached.
export const dynamic = 'force-dynamic';

function parseSort(value: string | undefined): PostSort {
  return POST_SORTS.includes(value as PostSort) ? (value as PostSort) : 'hot';
}

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; tag?: string; q?: string }>;
}) {
  const params = await searchParams;
  const sort = parseSort(params.sort);
  const query = { sort, tag: params.tag, q: params.q, limit: 20 };

  // The feed is what the reader came for, so it is awaited; the sidebar's two
  // extra round trips stream in behind their own Suspense boundary.
  const feed = await serverFetch<PostSummary[], { pagination: CursorPageMeta }>('/posts', {
    query,
  });

  return (
    <div className="container-page grid grid-cols-1 gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {params.q ? (
                <>
                  Results for <span className="text-accent">“{params.q}”</span>
                </>
              ) : params.tag ? (
                <>
                  Posts tagged <span className="text-accent">{params.tag}</span>
                </>
              ) : (
                'The feed'
              )}
            </h1>
            <p className="mt-0.5 text-sm text-ink-muted">
              {params.q
                ? 'Ranked by relevance.'
                : sort === 'hot'
                  ? 'Score blended with recency.'
                  : sort === 'top'
                    ? 'Highest scoring posts of all time.'
                    : sort === 'new'
                      ? 'Freshly published.'
                      : 'Where the conversation is.'}
            </p>
          </div>
          {!params.q && <FeedTabs active={sort} />}
        </header>

        <div className="overflow-hidden rounded-xl border border-hairline bg-surface">
          <Suspense fallback={<FeedSkeleton />}>
            <PostFeed
              query={query}
              initialData={{ items: feed.data, pagination: feed.meta.pagination }}
              showRank={!params.q && sort !== 'new'}
              emptyTitle={params.q ? 'Nothing matched that search' : 'The feed is empty'}
              emptyDescription={
                params.q
                  ? 'Try fewer words, or a different spelling.'
                  : 'Be the first to publish something.'
              }
            />
          </Suspense>
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Button asChild block className="lg:hidden">
          <Link href="/posts/new">
            <PenSquare />
            Write a post
          </Link>
        </Button>
        <Suspense fallback={<FeedSidebarSkeleton />}>
          <FeedSidebar />
        </Suspense>
      </aside>
    </div>
  );
}
