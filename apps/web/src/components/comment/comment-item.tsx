'use client';

import { MAX_COMMENT_DEPTH, type Comment } from '@devlink/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  CornerDownRight,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ReactionBar } from '@/components/post/reaction-bar';
import { MarkdownCompact } from '@/components/post/markdown';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from '@/components/ui/dropdown';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/errors';
import { queryKeys } from '@/lib/api/query-keys';
import { cn } from '@/lib/utils/cn';
import { timeAgo } from '@/lib/utils/format';
import { CommentForm } from './comment-form';

interface CommentItemProps {
  comment: Comment;
  postIdOrSlug: string;
  sort: string;
  depth?: number;
}

/**
 * One node in the thread.
 *
 * Nesting is drawn with a hover-highlighted rule down the left edge that also
 * collapses the subtree when clicked — the affordance Reddit and Hacker News
 * users already know, and the only one that keeps deep threads navigable on a
 * phone.
 */
export function CommentItem({ comment, postIdOrSlug, sort, depth = 0 }: CommentItemProps) {
  const queryClient = useQueryClient();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [extraReplies, setExtraReplies] = useState<Comment[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);

  const threadKey = queryKeys.comments.forPost(postIdOrSlug, sort);
  const refreshThread = () => queryClient.invalidateQueries({ queryKey: threadKey });

  const reply = useMutation({
    mutationFn: (body: string) =>
      endpoints.comments.create(postIdOrSlug, { body, parentId: comment.id }),
    onSuccess: () => {
      setReplying(false);
      toast.success('Reply posted');
      void refreshThread();
    },
    onError: (error) => toast.error('Could not reply', { description: errorMessage(error) }),
  });

  const edit = useMutation({
    mutationFn: (body: string) => endpoints.comments.update(comment.id, { body }),
    onSuccess: () => {
      setEditing(false);
      toast.success('Comment updated');
      void refreshThread();
    },
    onError: (error) => toast.error('Could not save', { description: errorMessage(error) }),
  });

  const remove = useMutation({
    mutationFn: () => endpoints.comments.remove(comment.id),
    onSuccess: () => {
      toast.success('Comment deleted');
      void refreshThread();
    },
    onError: (error) => toast.error('Could not delete', { description: errorMessage(error) }),
  });

  const loadMoreReplies = async () => {
    setLoadingReplies(true);
    try {
      const response = await endpoints.comments.replies(comment.id, { limit: 20 });
      const known = new Set([...comment.replies, ...extraReplies].map((item) => item.id));
      setExtraReplies((current) => [
        ...current,
        ...response.data.filter((item) => !known.has(item.id)),
      ]);
    } catch (error) {
      toast.error('Could not load replies', { description: errorMessage(error) });
    } finally {
      setLoadingReplies(false);
    }
  };

  const replies = [...comment.replies, ...extraReplies];
  const hiddenCount = Math.max(0, comment.replyCount - replies.length);
  const canReply = depth < MAX_COMMENT_DEPTH;

  return (
    <article id={`comment-${comment.id}`} className="relative">
      <div className="flex gap-2.5">
        {/* Thread rail: collapse control and visual nesting guide. */}
        <div className="flex shrink-0 flex-col items-center">
          {comment.author ? (
            <Avatar
              name={comment.author.name}
              username={comment.author.username}
              src={comment.author.avatarUrl}
              size="sm"
            />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-full bg-surface-sunken text-ink-subtle">
              <Trash2 className="size-3.5" />
            </span>
          )}

          {(replies.length > 0 || hiddenCount > 0) && (
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand thread' : 'Collapse thread'}
              className="group mt-1 flex w-4 flex-1 justify-center py-1"
            >
              <span className="w-px flex-1 rounded bg-hairline transition-colors group-hover:bg-accent" />
            </button>
          )}
        </div>

        <div className="min-w-0 flex-1 pb-3">
          <div className="flex items-center gap-1.5 text-[0.8125rem]">
            {comment.author ? (
              <Link
                href={`/developers/${comment.author.username}`}
                className="font-medium text-ink hover:text-accent"
              >
                {comment.author.name}
              </Link>
            ) : (
              <span className="font-medium text-ink-subtle">[deleted]</span>
            )}
            {comment.isAuthor && (
              <span className="rounded bg-accent-soft px-1.5 py-px text-[0.625rem] font-medium tracking-wide text-accent uppercase">
                You
              </span>
            )}
            <span className="text-ink-subtle" aria-hidden>
              ·
            </span>
            <time dateTime={comment.createdAt} className="text-ink-subtle">
              {timeAgo(comment.createdAt)}
            </time>
            {comment.isEdited && !comment.isDeleted && (
              <span className="text-ink-subtle">· edited</span>
            )}

            {collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="ml-1 inline-flex items-center gap-1 rounded px-1.5 text-xs font-medium text-accent hover:underline"
              >
                <ChevronDown className="size-3" />
                {comment.replyCount} hidden
              </button>
            )}

            {comment.isAuthor && !comment.isDeleted && !collapsed && (
              <Dropdown>
                <DropdownTrigger asChild>
                  <button
                    type="button"
                    aria-label="Comment actions"
                    className="ml-auto rounded p-1 text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-ink"
                  >
                    <MoreHorizontal className="size-3.5" />
                  </button>
                </DropdownTrigger>
                <DropdownContent>
                  <DropdownItem onSelect={() => setEditing(true)}>
                    <Pencil />
                    Edit
                  </DropdownItem>
                  <DropdownItem
                    onSelect={() => remove.mutate()}
                    className="text-negative [&_svg]:text-negative"
                  >
                    <Trash2 />
                    Delete
                  </DropdownItem>
                </DropdownContent>
              </Dropdown>
            )}
          </div>

          {!collapsed && (
            <>
              {editing ? (
                <div className="mt-1.5">
                  <CommentForm
                    initialValue={comment.body}
                    submitLabel="Save changes"
                    autoFocus
                    compact
                    onCancel={() => setEditing(false)}
                    onSubmit={(body) => edit.mutateAsync(body)}
                  />
                </div>
              ) : comment.isDeleted ? (
                <p className="mt-1 text-sm text-ink-subtle italic">
                  This comment was deleted by its author.
                </p>
              ) : (
                <div className="mt-1 text-[0.9375rem] text-ink-muted">
                  <MarkdownCompact>{comment.body}</MarkdownCompact>
                </div>
              )}

              {!editing && !comment.isDeleted && (
                <div className="mt-2 flex items-center gap-1.5">
                  <ReactionBar
                    reactions={comment.reactions}
                    viewerReaction={comment.viewerReaction}
                    onSet={async (type) =>
                      (await endpoints.comments.setReaction(comment.id, type)).data
                    }
                    onClear={async () => (await endpoints.comments.clearReaction(comment.id)).data}
                    size="sm"
                  />
                  {canReply && (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setReplying((value) => !value)}
                      aria-expanded={replying}
                    >
                      <MessageSquare />
                      Reply
                    </Button>
                  )}
                </div>
              )}

              {replying && (
                <div className="mt-2">
                  <CommentForm
                    autoFocus
                    compact
                    placeholder={`Reply to ${comment.author?.name ?? 'this comment'}…`}
                    submitLabel="Reply"
                    onCancel={() => setReplying(false)}
                    onSubmit={(body) => reply.mutateAsync(body)}
                  />
                </div>
              )}

              {replies.length > 0 && (
                <div className={cn('mt-1 space-y-1', depth < 4 && 'border-l border-hairline pl-3')}>
                  {replies.map((child) => (
                    <CommentItem
                      key={child.id}
                      comment={child}
                      postIdOrSlug={postIdOrSlug}
                      sort={sort}
                      depth={depth + 1}
                    />
                  ))}
                </div>
              )}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => void loadMoreReplies()}
                  disabled={loadingReplies}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.8125rem] font-medium text-accent transition-colors hover:bg-accent-soft disabled:opacity-60"
                >
                  <CornerDownRight className="size-3.5" />
                  {loadingReplies
                    ? 'Loading…'
                    : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'reply' : 'replies'}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
