'use client';

import type { DeveloperListItem, DeveloperQuery, OffsetPageMeta } from '@devlink/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DeveloperCard } from '@/components/profile/developer-card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { endpoints } from '@/lib/api/endpoints';
import { queryKeys } from '@/lib/api/query-keys';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { cn } from '@/lib/utils/cn';

const SORTS = [
  { value: 'reputation', label: 'Top' },
  { value: 'active', label: 'Most active' },
  { value: 'recent', label: 'Newest' },
];

/**
 * The directory is offset-paginated, unlike the feed: this list is stable
 * enough that page numbers mean something, and "137 developers" is genuinely
 * useful information here in a way it is not on a live feed.
 */
export function DeveloperDirectory({
  initialData,
}: {
  initialData: { items: DeveloperListItem[]; pagination: OffsetPageMeta };
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [page, setPage] = useState(Number(searchParams.get('page') ?? 1));
  const [sort, setSort] = useState(searchParams.get('sort') ?? 'reputation');
  const [openOnly, setOpenOnly] = useState(searchParams.get('availableForWork') === 'true');

  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  const query: Partial<DeveloperQuery> = {
    q: debouncedSearch || undefined,
    sort: sort as DeveloperQuery['sort'],
    page,
    limit: 12,
    ...(openOnly ? { availableForWork: true } : {}),
  };

  // Reflect the current view in the URL so it can be shared and restored.
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (sort !== 'reputation') params.set('sort', sort);
    if (openOnly) params.set('availableForWork', 'true');
    if (page > 1) params.set('page', String(page));

    const next = params.toString();
    router.replace(next ? `/developers?${next}` : '/developers', { scroll: false });
  }, [debouncedSearch, sort, openOnly, page, router]);

  const isDefaultView = !debouncedSearch && sort === 'reputation' && !openOnly && page === 1;

  const directory = useQuery({
    queryKey: queryKeys.developers.list(query),
    queryFn: async () => {
      const response = await endpoints.developers.list(query);
      return { items: response.data, pagination: response.meta.pagination };
    },
    initialData: isDefaultView ? initialData : undefined,
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search by name, handle or headline…"
          leadingIcon={<Search className="size-4" />}
          className="sm:max-w-sm"
          aria-label="Search developers"
        />

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={() => {
              setOpenOnly((value) => !value);
              setPage(1);
            }}
            aria-pressed={openOnly}
            className={cn(
              'h-8 rounded-lg border px-3 text-[0.8125rem] font-medium transition-colors',
              openOnly
                ? 'border-positive/30 bg-positive/10 text-positive'
                : 'border-hairline text-ink-muted hover:border-hairline-strong hover:text-ink',
            )}
          >
            Open to work
          </button>

          <Tabs
            size="sm"
            items={SORTS}
            active={sort}
            onSelect={(value) => {
              setSort(value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {directory.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : directory.isError ? (
        <ErrorState error={directory.error} onRetry={() => void directory.refetch()} />
      ) : directory.data.items.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No developers matched"
          description="Try a shorter search, or clear the filters."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setOpenOnly(false);
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-subtle">
            {directory.data.pagination.total}{' '}
            {directory.data.pagination.total === 1 ? 'developer' : 'developers'}
          </p>

          <div
            className={cn(
              'grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3',
              directory.isFetching && 'opacity-60',
            )}
          >
            {directory.data.items.map((developer) => (
              <DeveloperCard key={developer.id} developer={developer} />
            ))}
          </div>

          {directory.data.pagination.totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-ink-muted tabular-nums">
                Page {directory.data.pagination.page} of {directory.data.pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!directory.data.pagination.hasMore}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
