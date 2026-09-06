import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

const badge = cva(
  'inline-flex items-center gap-1 font-medium whitespace-nowrap transition-colors [&_svg]:size-3',
  {
    variants: {
      variant: {
        neutral: 'border border-hairline bg-surface-sunken text-ink-muted',
        accent: 'border border-accent/20 bg-accent-soft text-accent',
        outline: 'border border-hairline text-ink-muted',
        positive: 'border border-positive/20 bg-positive/10 text-positive',
        hot: 'border border-hot/20 bg-hot/10 text-hot',
      },
      size: {
        sm: 'h-5 rounded-md px-1.5 text-[0.6875rem]',
        md: 'h-6 rounded-md px-2 text-xs',
      },
    },
    defaultVariants: { variant: 'neutral', size: 'md' },
  },
);

export function Badge({
  className,
  variant,
  size,
  children,
}: VariantProps<typeof badge> & { className?: string; children: ReactNode }) {
  return <span className={cn(badge({ variant, size }), className)}>{children}</span>;
}
