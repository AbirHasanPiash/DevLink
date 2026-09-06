'use client';

import { COMMENT_BODY_MAX, CommentBodySchema } from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { useSession } from '@/lib/auth/session';
import { cn } from '@/lib/utils/cn';

const schema = z.object({ body: CommentBodySchema });
type FormValues = z.infer<typeof schema>;

interface CommentFormProps {
  onSubmit: (body: string) => Promise<unknown>;
  onCancel?: () => void;
  placeholder?: string;
  submitLabel?: string;
  initialValue?: string;
  autoFocus?: boolean;
  compact?: boolean;
}

/**
 * The single comment composer, reused for new comments, replies and edits.
 *
 * Validation comes from the same zod schema the API enforces, so the client
 * rejects exactly what the server would — no drift between the two, and no
 * pointless round trip to discover a comment is too short.
 */
export function CommentForm({
  onSubmit,
  onCancel,
  placeholder = 'Share what you think…',
  submitLabel = 'Comment',
  initialValue = '',
  autoFocus = false,
  compact = false,
}: CommentFormProps) {
  const { user, isAuthenticated } = useSession();
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { body: initialValue },
    mode: 'onSubmit',
  });

  const body = useWatch({ control: form.control, name: 'body' }) ?? '';
  const remaining = COMMENT_BODY_MAX - body.length;

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  if (!isAuthenticated) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-hairline-strong px-4 py-3.5">
        <p className="text-sm text-ink-muted">Sign in to join the discussion.</p>
        <Button size="sm" variant="secondary" onClick={() => router.push('/login')}>
          Sign in
        </Button>
      </div>
    );
  }

  const submit = form.handleSubmit(async (values) => {
    await onSubmit(values.body);
    form.reset({ body: '' });
  });

  const { ref: registerRef, ...bodyField } = form.register('body');

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className={cn('flex gap-3', compact ? 'py-2' : 'py-1')}
    >
      {user && !compact && (
        <Avatar name={user.name} username={user.username} src={user.avatarUrl} size="sm" />
      )}

      <div className="min-w-0 flex-1 space-y-2">
        <Textarea
          {...bodyField}
          ref={(node) => {
            registerRef(node);
            textareaRef.current = node;
          }}
          placeholder={placeholder}
          rows={compact ? 3 : 4}
          error={form.formState.errors.body?.message}
          onKeyDown={(event) => {
            // ⌘/Ctrl + Enter submits, the convention everywhere else developers type.
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              void submit();
            }
            if (event.key === 'Escape' && onCancel) onCancel();
          }}
        />

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-ink-subtle">
            Markdown supported ·{' '}
            <kbd className="rounded border border-hairline bg-surface-sunken px-1 font-mono text-[0.6875rem]">
              ⌘↵
            </kbd>{' '}
            to post
            {remaining < 200 && (
              <span className={cn('ml-2', remaining < 0 && 'font-medium text-negative')}>
                {remaining} left
              </span>
            )}
          </p>

          <div className="flex gap-2">
            {onCancel && (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              size="sm"
              loading={form.formState.isSubmitting}
              disabled={body.trim().length === 0}
            >
              {submitLabel}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
