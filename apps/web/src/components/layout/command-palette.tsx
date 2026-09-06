'use client';

import type { DeveloperListItem, PostSummary, Tag } from '@devlink/contracts';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { Dialog } from 'radix-ui';
import { FileText, Hash, Home, PenSquare, Search, Settings, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { endpoints } from '@/lib/api/endpoints';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { useSession } from '@/lib/auth/session';
import { cn } from '@/lib/utils/cn';

/**
 * ⌘K search.
 *
 * Searching a developer community means three different things — a post, a
 * person, or a topic — so the palette queries all three and groups the results,
 * rather than making the user pick a search mode first.
 */
export function CommandPaletteTrigger() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === '/' && !isTypingTarget(event.target)) {
        event.preventDefault();
        setOpen(true);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'group flex items-center gap-2 rounded-lg border border-hairline bg-surface-sunken',
          'h-8 pr-2 pl-2.5 text-sm text-ink-subtle transition-colors hover:border-hairline-strong hover:text-ink-muted',
          'sm:w-56 lg:w-64',
        )}
        aria-label="Search DevLink"
      >
        <Search className="size-4 shrink-0" />
        <span className="hidden flex-1 text-left sm:inline">Search…</span>
        <kbd className="hidden shrink-0 rounded border border-hairline bg-surface px-1.5 font-mono text-[0.6875rem] leading-5 text-ink-subtle sm:inline">
          ⌘K
        </kbd>
      </button>

      <CommandPalette open={open} onOpenChange={setOpen} />
    </>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { isAuthenticated, user } = useSession();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query.trim(), 220);

  const { data, isFetching } = useQuery({
    queryKey: ['command-palette', debounced],
    enabled: open && debounced.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const [posts, developers, tags] = await Promise.all([
        endpoints.posts.list({ q: debounced, limit: 5 }),
        endpoints.developers.list({ q: debounced, limit: 4 }),
        endpoints.tags.list({ q: debounced, limit: 5 }),
      ]);
      return {
        posts: posts.data as PostSummary[],
        developers: developers.data as DeveloperListItem[],
        tags: tags.data as Tag[],
      };
    },
  });

  const go = useCallback(
    (href: string) => {
      onOpenChange(false);
      setQuery('');
      router.push(href);
    },
    [onOpenChange, router],
  );

  const hasResults =
    (data?.posts.length ?? 0) + (data?.developers.length ?? 0) + (data?.tags.length ?? 0) > 0;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 overlay-in bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-label="Search"
          className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl pop-in -translate-x-1/2 overflow-hidden rounded-2xl border border-hairline bg-surface-raised shadow-[var(--shadow-pop)]"
        >
          <Dialog.Title className="sr-only">Search DevLink</Dialog.Title>

          <Command shouldFilter={false} loop>
            <div className="flex items-center gap-2.5 border-b border-hairline px-4">
              <Search className="size-4 shrink-0 text-ink-subtle" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                autoFocus
                placeholder="Search posts, developers and tags…"
                className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-subtle"
              />
              {isFetching && (
                <span className="size-3.5 animate-spin rounded-full border-2 border-hairline-strong border-t-accent" />
              )}
            </div>

            <Command.List className="max-h-[min(60vh,26rem)] overflow-y-auto overscroll-contain p-2">
              {debounced.length < 2 && (
                <Command.Group heading="Jump to" className={groupClass}>
                  <PaletteItem icon={<Home />} label="Feed" onSelect={() => go('/')} />
                  <PaletteItem
                    icon={<Users />}
                    label="Browse developers"
                    onSelect={() => go('/developers')}
                  />
                  {isAuthenticated && (
                    <>
                      <PaletteItem
                        icon={<PenSquare />}
                        label="Write a post"
                        onSelect={() => go('/posts/new')}
                      />
                      <PaletteItem
                        icon={<Settings />}
                        label="Edit your profile"
                        onSelect={() => go('/settings')}
                      />
                      {user && (
                        <PaletteItem
                          icon={<Users />}
                          label="Your profile"
                          onSelect={() => go(`/developers/${user.username}`)}
                        />
                      )}
                    </>
                  )}
                </Command.Group>
              )}

              {debounced.length >= 2 && !isFetching && !hasResults && (
                <p className="px-3 py-8 text-center text-sm text-ink-muted">
                  Nothing matched <span className="font-medium text-ink">“{debounced}”</span>
                </p>
              )}

              {data && data.posts.length > 0 && (
                <Command.Group heading="Posts" className={groupClass}>
                  {data.posts.map((post) => (
                    <PaletteItem
                      key={post.id}
                      icon={<FileText />}
                      label={post.title}
                      meta={`@${post.author.username} · ${post.score} pts`}
                      onSelect={() => go(`/posts/${post.slug}`)}
                    />
                  ))}
                </Command.Group>
              )}

              {data && data.developers.length > 0 && (
                <Command.Group heading="Developers" className={groupClass}>
                  {data.developers.map((developer) => (
                    <PaletteItem
                      key={developer.id}
                      icon={
                        <Avatar
                          name={developer.name}
                          username={developer.username}
                          src={developer.avatarUrl}
                          size="xs"
                        />
                      }
                      label={developer.name}
                      meta={developer.headline ?? `@${developer.username}`}
                      onSelect={() => go(`/developers/${developer.username}`)}
                    />
                  ))}
                </Command.Group>
              )}

              {data && data.tags.length > 0 && (
                <Command.Group heading="Tags" className={groupClass}>
                  {data.tags.map((tag) => (
                    <PaletteItem
                      key={tag.id}
                      icon={<Hash />}
                      label={tag.name}
                      meta={`${tag.postCount} post${tag.postCount === 1 ? '' : 's'}`}
                      onSelect={() => go(`/tags/${tag.slug}`)}
                    />
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const groupClass =
  '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[0.6875rem] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-subtle';

function PaletteItem({
  icon,
  label,
  meta,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  meta?: string;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      value={`${label} ${meta ?? ''}`}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink outline-none data-[selected=true]:bg-surface-sunken [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-subtle"
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {meta && <span className="shrink-0 truncate text-xs text-ink-subtle">{meta}</span>}
    </Command.Item>
  );
}
