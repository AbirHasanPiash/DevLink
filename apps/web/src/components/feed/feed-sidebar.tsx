import type { DeveloperListItem, Tag } from '@devlink/contracts';
import { serverFetch } from '@/lib/api/server';
import { Skeleton } from '@/components/ui/skeleton';
import { TopDevelopers, TrendingTags } from './sidebar';

/**
 * The sidebar is two extra round trips that the feed itself does not need, so it
 * streams in behind its own Suspense boundary. Crucially the boundary lives
 * *inside* the page rather than in a route-level `loading.tsx`: a route-level
 * boundary flushes — and therefore commits HTTP 200 — before the page body has
 * had a chance to call `notFound()`, which silently turns every missing post
 * into a 200 response.
 */
export async function FeedSidebar() {
  const [tags, developers] = await Promise.all([
    serverFetch<Tag[]>('/tags', { query: { limit: 8 } }),
    serverFetch<DeveloperListItem[]>('/developers', { query: { limit: 5, sort: 'reputation' } }),
  ]);

  return (
    <>
      <TrendingTags tags={tags.data} />
      <TopDevelopers developers={developers.data} />
    </>
  );
}

export function FeedSidebarSkeleton() {
  return (
    <>
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </>
  );
}
