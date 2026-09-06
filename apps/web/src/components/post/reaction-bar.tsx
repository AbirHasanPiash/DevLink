'use client';

import type { ReactionCounts, ReactionState, ReactionType } from '@devlink/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/api/errors';
import { useSession } from '@/lib/auth/session';
import { cn } from '@/lib/utils/cn';
import { compactNumber } from '@/lib/utils/format';

interface ReactionBarProps {
  reactions: ReactionCounts;
  viewerReaction: ReactionType | null;
  onSet: (type: ReactionType) => Promise<ReactionState>;
  onClear: () => Promise<ReactionState>;
  /** Query keys to refresh once the authoritative counts land. */
  invalidate?: readonly (readonly unknown[])[];
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Like / dislike, updated optimistically.
 *
 * The pattern is deliberate:
 *   1. compute the next state locally and render it immediately,
 *   2. call an *idempotent* endpoint (PUT to set, DELETE to clear), so a retry
 *      or a double click can never leave the UI and the server disagreeing,
 *   3. replace the guess with the counts the server returns — one round trip,
 *      no refetch, no flicker,
 *   4. roll back to the exact pre-click state if the request fails.
 */
export function ReactionBar({
  reactions,
  viewerReaction,
  onSet,
  onClear,
  invalidate = [],
  size = 'md',
  className,
}: ReactionBarProps) {
  const { isAuthenticated } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [pulsing, setPulsing] = useState<ReactionType | null>(null);

  // Local state holds only the *optimistic override*; the props remain the
  // source of truth. When the server sends newer counts (a navigation, a
  // refetch, another tab), the override is dropped during render rather than in
  // an effect — no extra commit, and no window where the two disagree.
  const serverState = { reactions, viewerReaction };
  const serverKey = `${reactions.likes}:${reactions.dislikes}:${viewerReaction ?? 'none'}`;

  const [override, setOverride] = useState<typeof serverState | null>(null);
  const [syncedKey, setSyncedKey] = useState(serverKey);

  if (syncedKey !== serverKey) {
    setSyncedKey(serverKey);
    setOverride(null);
  }

  const state = override ?? serverState;

  const mutation = useMutation({
    mutationFn: (next: ReactionType | null) => (next ? onSet(next) : onClear()),
    onSuccess: (result) => {
      // Replace the guess with what the server actually counted.
      setOverride({ reactions: result.reactions, viewerReaction: result.viewerReaction });
      setSyncedKey(
        `${result.reactions.likes}:${result.reactions.dislikes}:${result.viewerReaction ?? 'none'}`,
      );
      for (const key of invalidate) {
        void queryClient.invalidateQueries({ queryKey: [...key] });
      }
    },
  });

  const react = (type: ReactionType) => {
    if (!isAuthenticated) {
      toast('Sign in to react', {
        description: 'Reactions decide what rises to the top of the feed.',
        action: { label: 'Sign in', onClick: () => router.push('/login') },
      });
      return;
    }

    const previous = override;
    const next = state.viewerReaction === type ? null : type;

    // Optimistic: apply the delta this click implies.
    const likes =
      state.reactions.likes + (next === 'LIKE' ? 1 : 0) - (state.viewerReaction === 'LIKE' ? 1 : 0);
    const dislikes =
      state.reactions.dislikes +
      (next === 'DISLIKE' ? 1 : 0) -
      (state.viewerReaction === 'DISLIKE' ? 1 : 0);

    setOverride({ reactions: { likes, dislikes }, viewerReaction: next });
    if (next) {
      setPulsing(next);
      setTimeout(() => setPulsing(null), 320);
    }

    mutation.mutate(next, {
      onError: (error) => {
        // Roll back to exactly the state this click started from.
        setOverride(previous);
        toast.error('Could not save your reaction', { description: errorMessage(error) });
      },
    });
  };

  const compact = size === 'sm';

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-lg border border-hairline bg-surface-sunken p-0.5',
        className,
      )}
    >
      <ReactionButton
        active={state.viewerReaction === 'LIKE'}
        pulsing={pulsing === 'LIKE'}
        count={state.reactions.likes}
        compact={compact}
        tone="positive"
        label={state.viewerReaction === 'LIKE' ? 'Remove your like' : 'Like this'}
        icon={<ThumbsUp />}
        onClick={() => react('LIKE')}
      />
      <span className="h-4 w-px bg-hairline" aria-hidden />
      <ReactionButton
        active={state.viewerReaction === 'DISLIKE'}
        pulsing={pulsing === 'DISLIKE'}
        count={state.reactions.dislikes}
        compact={compact}
        tone="negative"
        label={state.viewerReaction === 'DISLIKE' ? 'Remove your dislike' : 'Dislike this'}
        icon={<ThumbsDown />}
        onClick={() => react('DISLIKE')}
      />
    </div>
  );
}

function ReactionButton({
  active,
  pulsing,
  count,
  compact,
  tone,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  pulsing: boolean;
  count: number;
  compact: boolean;
  tone: 'positive' | 'negative';
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${label} (${count})`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md font-medium transition-colors',
        compact ? 'h-6 px-1.5 text-xs' : 'h-7 px-2 text-[0.8125rem]',
        '[&_svg]:size-3.5',
        active
          ? tone === 'positive'
            ? 'bg-positive/12 text-positive'
            : 'bg-negative/12 text-negative'
          : 'text-ink-subtle hover:bg-surface hover:text-ink',
      )}
    >
      <span className={cn('inline-flex', pulsing && 'animate-pop')}>{icon}</span>
      <span className="tabular-nums">{compactNumber(count)}</span>
    </button>
  );
}
