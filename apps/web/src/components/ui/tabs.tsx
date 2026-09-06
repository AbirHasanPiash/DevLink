'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils/cn';

export interface TabItem {
  value: string;
  label: string;
  href?: string;
  icon?: React.ReactNode;
  count?: number;
}

/**
 * A segmented control that works both as links (so feed sorts are shareable,
 * bookmarkable URLs) and as buttons.
 */
export function Tabs({
  items,
  active,
  onSelect,
  className,
  size = 'md',
}: {
  items: TabItem[];
  active: string;
  onSelect?: (value: string) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role={onSelect ? 'tablist' : undefined}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border border-hairline bg-surface-sunken p-0.5',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.value === active;
        const content = (
          <>
            {item.icon}
            {item.label}
            {item.count !== undefined && (
              <span className={cn('text-[0.6875rem]', isActive ? 'opacity-70' : 'opacity-60')}>
                {item.count}
              </span>
            )}
          </>
        );
        const classes = cn(
          'inline-flex items-center gap-1.5 rounded-md font-medium transition-colors [&_svg]:size-3.5',
          size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[0.8125rem]',
          isActive
            ? 'bg-surface text-ink shadow-[var(--shadow-card)]'
            : 'text-ink-muted hover:text-ink',
        );

        return item.href ? (
          <Link
            key={item.value}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={classes}
            scroll={false}
          >
            {content}
          </Link>
        ) : (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect?.(item.value)}
            className={classes}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
