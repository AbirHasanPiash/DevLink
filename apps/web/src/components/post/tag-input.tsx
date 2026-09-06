'use client';

import { MAX_TAGS_PER_POST, type Tag } from '@devlink/contracts';
import { useQuery } from '@tanstack/react-query';
import { Hash, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Field } from '@/components/ui/input';
import { endpoints } from '@/lib/api/endpoints';
import { queryKeys } from '@/lib/api/query-keys';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { cn } from '@/lib/utils/cn';

const normalise = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[\s._/]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');

/**
 * Tag entry with suggestions from the tags that already exist.
 *
 * Normalisation mirrors the server's exactly, so what the author sees as they
 * type is what actually gets stored — no surprise transformation on save.
 */
export function TagInput({
  value,
  onChange,
  error,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  error?: string;
}) {
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounced = useDebouncedValue(normalise(draft), 220);

  const { data: suggestions } = useQuery({
    queryKey: queryKeys.tags.list(debounced),
    enabled: focused,
    staleTime: 60_000,
    queryFn: async () => (await endpoints.tags.list({ q: debounced || undefined, limit: 8 })).data,
  });

  const add = (raw: string) => {
    const tag = normalise(raw);
    if (!tag || value.includes(tag) || value.length >= MAX_TAGS_PER_POST) return;
    onChange([...value, tag]);
    setDraft('');
  };

  const remove = (tag: string) => onChange(value.filter((item) => item !== tag));

  const available = (suggestions ?? []).filter((tag: Tag) => !value.includes(tag.slug));
  const isFull = value.length >= MAX_TAGS_PER_POST;

  return (
    <Field
      id="post-tags"
      label="Tags"
      error={error}
      hint={`Up to ${MAX_TAGS_PER_POST}. Press Enter or comma to add.`}
      aside={
        <span className="text-xs text-ink-subtle tabular-nums">
          {value.length}/{MAX_TAGS_PER_POST}
        </span>
      }
    >
      <div className="relative">
        <div
          onClick={() => inputRef.current?.focus()}
          className={cn(
            'flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2 py-1.5',
            'transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15',
          )}
        >
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-accent/20 bg-accent-soft pr-1 pl-2 text-xs font-medium text-accent"
            >
              {tag}
              <button
                type="button"
                onClick={() => remove(tag)}
                aria-label={`Remove tag ${tag}`}
                className="rounded p-0.5 transition-colors hover:bg-accent/15"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}

          <input
            ref={inputRef}
            id="post-tags"
            value={draft}
            disabled={isFull}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 150)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                add(draft);
              }
              if (event.key === 'Backspace' && draft === '' && value.length > 0) {
                remove(value.at(-1) as string);
              }
            }}
            placeholder={isFull ? 'Tag limit reached' : value.length ? '' : 'postgresql, nestjs…'}
            className="h-6 min-w-32 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-subtle disabled:cursor-not-allowed"
          />
        </div>

        {focused && !isFull && available.length > 0 && (
          <ul className="absolute z-20 mt-1.5 w-full pop-in overflow-hidden rounded-lg border border-hairline bg-surface-raised p-1 shadow-[var(--shadow-pop)]">
            {available.map((tag) => (
              <li key={tag.id}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => add(tag.slug)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm text-ink transition-colors hover:bg-surface-sunken"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Hash className="size-3.5 text-ink-subtle" />
                    {tag.name}
                  </span>
                  <span className="text-xs text-ink-subtle">{tag.postCount}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
