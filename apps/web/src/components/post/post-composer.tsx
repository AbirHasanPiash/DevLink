'use client';

import {
  CreatePostSchema,
  POST_BODY_MAX,
  POST_TITLE_MAX,
  type PostDetail,
} from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Eye, Pencil, Save, Send, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';
import { Markdown } from './markdown';
import { TagInput } from './tag-input';

const DRAFT_KEY = 'devlink:post-draft';
const DRAFT_DEBOUNCE_MS = 800;

/**
 * `tags` carries a zod `.default([])`, so what the form holds (input) and what
 * validation produces (output) are different types. react-hook-form models that
 * with three generics; using them keeps `handleSubmit` correctly typed as the
 * validated payload rather than the raw field values.
 */
type ComposerInput = z.input<typeof CreatePostSchema>;
type ComposerOutput = z.output<typeof CreatePostSchema>;

interface Draft {
  title: string;
  body: string;
  tags: string[];
  savedAt: number;
}

/**
 * The post editor.
 *
 * Two things make this bearable to actually use: a live preview rendered
 * through the exact same markdown pipeline as the published post, and a draft
 * that survives a closed tab. Losing a half-written post to a stray ⌘W is the
 * fastest way to stop someone writing a second one.
 */
export function PostComposer({ post }: { post?: PostDetail }) {
  const router = useRouter();
  const isEditing = Boolean(post);
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [draftRestored, setDraftRestored] = useState(false);

  const form = useForm<ComposerInput, unknown, ComposerOutput>({
    resolver: zodResolver(CreatePostSchema),
    defaultValues: {
      title: post?.title ?? '',
      body: post?.body ?? '',
      tags: post?.tags.map((tag) => tag.slug) ?? [],
    },
    mode: 'onBlur',
  });

  const title = useWatch({ control: form.control, name: 'title' }) ?? '';
  const body = useWatch({ control: form.control, name: 'body' }) ?? '';
  const tags = useWatch({ control: form.control, name: 'tags' }) ?? [];
  // `tags` is a fresh array on every render; the effect below needs a value
  // that only changes when the tags themselves do.
  const tagsKey = tags.join(',');

  // Restore a draft (new posts only — an edit already has its own content).
  //
  // This is the legitimate use of an effect: reading a value out of an external
  // store (localStorage) that does not exist during the server render. It runs
  // exactly once, on mount.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (isEditing) return;
    try {
      const stored = window.localStorage.getItem(DRAFT_KEY);
      if (!stored) return;
      const draft = JSON.parse(stored) as Draft;
      if (!draft.title && !draft.body) return;

      form.reset({ title: draft.title, body: draft.body, tags: draft.tags ?? [] });
      setDraftRestored(true);
    } catch {
      window.localStorage.removeItem(DRAFT_KEY);
    }
    // Runs once on mount, deliberately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Autosave.
  useEffect(() => {
    if (isEditing) return;
    if (!title && !body && tags.length === 0) return;

    const timer = window.setTimeout(() => {
      const draft: Draft = { title, body, tags, savedAt: Date.now() };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    }, DRAFT_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body, tagsKey, isEditing]);

  const clearDraft = useCallback(() => {
    window.localStorage.removeItem(DRAFT_KEY);
    form.reset({ title: '', body: '', tags: [] });
    setDraftRestored(false);
    toast.success('Draft discarded');
  }, [form]);

  const submit = useMutation({
    mutationFn: (values: ComposerOutput) =>
      post ? endpoints.posts.update(post.id, values) : endpoints.posts.create(values),
    onSuccess: (response) => {
      if (!isEditing) window.localStorage.removeItem(DRAFT_KEY);
      toast.success(isEditing ? 'Post updated' : 'Published');
      router.push(`/posts/${response.data.slug}`);
      router.refresh();
    },
    onError: (error) => {
      if (isApiError(error)) {
        for (const [field, message] of Object.entries(error.fieldErrors())) {
          form.setError(field as keyof ComposerInput, { message });
        }
      }
      toast.error(isEditing ? 'Could not save' : 'Could not publish', {
        description: errorMessage(error),
      });
    },
  });

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const readingMinutes = Math.max(1, Math.round(words / 220));

  return (
    <form
      onSubmit={form.handleSubmit((values) => submit.mutate(values))}
      className="space-y-5"
      noValidate
    >
      {draftRestored && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/25 bg-accent-soft px-4 py-3">
          <p className="text-sm text-ink">We restored an unsaved draft from this browser.</p>
          <Button type="button" variant="ghost" size="sm" onClick={clearDraft}>
            <Trash2 />
            Discard it
          </Button>
        </div>
      )}

      <Input
        {...form.register('title')}
        label="Title"
        placeholder="What did you learn, and what should someone do differently?"
        autoFocus
        maxLength={POST_TITLE_MAX + 20}
        error={form.formState.errors.title?.message}
        className="h-12 text-lg font-medium"
        aside={
          <span
            className={cn(
              'text-xs tabular-nums',
              title.length > POST_TITLE_MAX ? 'font-medium text-negative' : 'text-ink-subtle',
            )}
          >
            {title.length}/{POST_TITLE_MAX}
          </span>
        }
      />

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <Tabs
            size="sm"
            active={mode}
            onSelect={(value) => setMode(value as 'write' | 'preview')}
            items={[
              { value: 'write', label: 'Write', icon: <Pencil /> },
              { value: 'preview', label: 'Preview', icon: <Eye /> },
            ]}
          />
          <p className="text-xs text-ink-subtle">
            {words} words · about {readingMinutes} min read
          </p>
        </div>

        {mode === 'write' ? (
          <Textarea
            {...form.register('body')}
            placeholder={
              'Write in markdown.\n\n## A heading\n\nA paragraph, a `code span`, and a fenced block:\n\n```ts\nconst answer = 42;\n```'
            }
            rows={20}
            maxLength={POST_BODY_MAX}
            error={form.formState.errors.body?.message}
            className="min-h-[26rem] font-mono text-[0.8125rem] leading-relaxed"
          />
        ) : (
          <div className="min-h-[26rem] rounded-lg border border-hairline bg-surface p-5">
            {body.trim() ? (
              <Markdown>{body}</Markdown>
            ) : (
              <p className="text-sm text-ink-subtle">Nothing to preview yet.</p>
            )}
          </div>
        )}
      </div>

      <Controller
        control={form.control}
        name="tags"
        render={({ field, fieldState }) => (
          <TagInput
            value={field.value ?? []}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-5">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" loading={submit.isPending}>
          {isEditing ? <Save /> : <Send />}
          {isEditing ? 'Save changes' : 'Publish post'}
        </Button>
      </div>
    </form>
  );
}
