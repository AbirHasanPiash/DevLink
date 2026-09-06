'use client';

import { COMMENT_SORTS, type Comment, type CommentSort } from '@devlink/contracts';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessagesSquare } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { CommentSkeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/errors';
import { queryKeys } from '@/lib/api/query-keys';
import { pluralize } from '@/lib/utils/format';
import { CommentForm } from './comment-form';
import { CommentItem } from './comment-item';

const SORT_LABELS: Record<CommentSort, string> = {
  best: 'Best',
  new: 'Newest',
  old: 'Oldest',
};

export function CommentThread({
  postIdOrSlug,
  commentCount,
  initialComments,
}: {
  postIdOrSlug: string;
  commentCount: number;
  initialComments?: { items: Comment[]; nextCursor: string | null };
}) {
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<CommentSort>('best');

  const thread = useInfiniteQuery({
    queryKey: queryKeys.comments.forPost(postIdOrSlug, sort),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const response = await endpoints.comments.list(postIdOrSlug, {
        sort,
        cursor: pageParam,
        limit: 20,
      });
      return { items: response.data, nextCursor: response.meta.pagination.nextCursor };
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // Only the default sort was server-rendered.
    initialData:
      sort === 'best' && initialComments
        ? { pages: [initialComments], pageParams: [undefined] }
        : undefined,
  });

  const create = useMutation({
    mutationFn: (body: string) => endpoints.comments.create(postIdOrSlug, { body }),
    onSuccess: () => {
      toast.success('Comment posted');
      void queryClient.invalidateQueries({ queryKey: queryKeys.comments.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts.detail(postIdOrSlug) });
    },
    onError: (error) => toast.error('Could not post', { description: errorMessage(error) }),
  });

  const comments = thread.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section id="comments" className="scroll-mt-20">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight text-ink">
          {commentCount === 0 ? 'Discussion' : pluralize(commentCount, 'comment')}
        </h2>
        {comments.length > 1 && (
          <Tabs
            size="sm"
            active={sort}
            onSelect={(value) => setSort(value as CommentSort)}
            items={COMMENT_SORTS.map((value) => ({ value, label: SORT_LABELS[value] }))}
          />
        )}
      </header>

      <div className="mb-6 rounded-xl border border-hairline bg-surface p-3 sm:p-4">
        <CommentForm
          onSubmit={(body) => create.mutateAsync(body)}
          placeholder="Add to the discussion. Be specific — the good comments here are the ones with detail."
        />
      </div>

      {thread.isPending ? (
        <div>
          <CommentSkeleton />
          <CommentSkeleton />
          <CommentSkeleton />
        </div>
      ) : thread.isError ? (
        <ErrorState
          error={thread.error}
          title="Could not load the discussion"
          onRetry={() => void thread.refetch()}
        />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare />}
          title="No comments yet"
          description="Be the first to say something useful about this post."
        />
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              postIdOrSlug={postIdOrSlug}
              sort={sort}
            />
          ))}
        </div>
      )}

      {thread.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="secondary"
            size="sm"
            loading={thread.isFetchingNextPage}
            onClick={() => void thread.fetchNextPage()}
          >
            Load more comments
          </Button>
        </div>
      )}
    </section>
  );
}
