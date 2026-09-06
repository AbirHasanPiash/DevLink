'use client';

import { PenSquare, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { useSession } from '@/lib/auth/session';
import { CommandPaletteTrigger } from './command-palette';
import { Logo } from './logo';
import { ThemeToggle } from './theme-toggle';
import { UserMenu } from './user-menu';

const NAV = [
  { href: '/', label: 'Feed', match: (path: string) => path === '/' || path.startsWith('/posts') },
  {
    href: '/developers',
    label: 'Developers',
    match: (path: string) => path.startsWith('/developers'),
  },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { isAuthenticated } = useSession();

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/80 backdrop-blur-xl">
      <div className="container-page flex h-14 items-center gap-3">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-ink"
        >
          <Logo />
          <span className="hidden text-[0.9375rem] sm:inline">DevLink</span>
        </Link>

        <nav aria-label="Primary" className="ml-1 hidden items-center gap-0.5 sm:flex">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  active ? 'bg-surface-sunken text-ink' : 'text-ink-muted hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <CommandPaletteTrigger />

          {isAuthenticated && (
            <Button size="sm" className="hidden sm:inline-flex" asChild>
              <Link href="/posts/new">
                <PenSquare />
                Write
              </Link>
            </Button>
          )}

          <ThemeToggle />
          <UserMenu />
        </div>
      </div>

      {/* Compact nav for phones. */}
      <nav aria-label="Primary" className="container-page flex gap-1 pb-2 sm:hidden">
        {NAV.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex-1 rounded-lg px-3 py-1.5 text-center text-sm font-medium transition-colors',
                active ? 'bg-surface-sunken text-ink' : 'text-ink-muted',
              )}
            >
              {item.label}
            </Link>
          );
        })}
        <Link
          href="/posts/new"
          aria-label="Write a post"
          className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink"
        >
          <PenSquare className="size-4" />
        </Link>
      </nav>
    </header>
  );
}

export { Search };
