import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

/**
 * The shared shape of every "nothing here" moment.
 *
 * An empty state should say what happened, why, and what to do next — an icon
 * and the word "Empty" leaves the user stuck.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-16 text-center', className)}>
      {icon && (
        <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-hairline bg-surface-sunken text-ink-subtle [&_svg]:size-5">
          {icon}
        </div>
      )}
      <p className="text-[0.9375rem] font-semibold text-ink">{title}</p>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-muted">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
