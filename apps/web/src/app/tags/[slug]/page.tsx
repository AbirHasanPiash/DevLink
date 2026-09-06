import type { CursorPageMeta, PostSummary, Tag } from '@devlink/contracts';
import { Hash } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FeedTabs } from '@/components/feed/feed-tabs';
import { PostFeed } from '@/components/feed/post-feed';
import { serverFetch, serverFetchOrNull } from '@/lib/api/server';
import { pluralize } from '@/lib/utils/format';
import { POST_SORTS, type PostSort } from '@devlink/contracts';

export const dynamic = 'force-dynamic';

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return { title: `#${slug}`, description: `Posts tagged ${slug} on DevLink.` };
}

export default async function TagPage({ params, searchParams }: Params) {
  const [{ slug }, { sort: rawSort }] = await Promise.all([params, searchParams]);
  const sort: PostSort = POST_SORTS.includes(rawSort as PostSort) ? (rawSort as PostSort) : 'hot';

  const tag = await serverFetchOrNull<Tag>(`/tags/${encodeURIComponent(slug)}`);
  if (!tag) notFound();

  const query = { tag: slug, sort, limit: 20 };
  const feed = await serverFetch<PostSummary[], { pagination: CursorPageMeta }>('/posts', {
    query,
  });

  return (
    <div className="container-page max-w-3xl pt-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-ink">
            <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Hash className="size-4" />
            </span>
            {tag.data.name}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{pluralize(tag.data.postCount, 'post')}</p>
        </div>
        <FeedTabs active={sort} />
      </header>

      <div className="overflow-hidden rounded-xl border border-hairline bg-surface">
        <PostFeed
          query={query}
          initialData={{ items: feed.data, pagination: feed.meta.pagination }}
          emptyTitle={`Nothing tagged ${tag.data.name} yet`}
          emptyDescription="Publish something with this tag and it will show up here."
        />
      </div>
    </div>
  );
}
