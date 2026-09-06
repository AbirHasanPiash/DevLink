'use client';

import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';

const button = cva(
  [
    'relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap',
    'font-medium transition-[background-color,color,box-shadow,transform] duration-150',
    'active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-ink shadow-sm hover:bg-accent-hover',
        secondary:
          'border border-hairline bg-surface-raised text-ink hover:border-hairline-strong hover:bg-surface-sunken',
        ghost: 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
        outline: 'border border-hairline-strong text-ink hover:bg-surface-sunken',
        danger: 'bg-negative text-white hover:opacity-90',
        link: 'text-accent underline-offset-4 hover:underline',
      },
      size: {
        xs: 'h-7 rounded-md px-2 text-xs [&_svg]:size-3.5',
        sm: 'h-8 rounded-md px-3 text-sm [&_svg]:size-4',
        md: 'h-9.5 rounded-lg px-4 text-sm [&_svg]:size-4',
        lg: 'h-11 rounded-lg px-5 text-[0.9375rem] [&_svg]:size-[1.125rem]',
        icon: 'size-9 rounded-lg [&_svg]:size-[1.125rem]',
        'icon-sm': 'size-8 rounded-md [&_svg]:size-4',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> {
  asChild?: boolean;
  /** Shows a spinner and blocks interaction; keeps the label for layout stability. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, block, asChild, loading, children, disabled, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      ref={ref}
      className={cn(button({ variant, size, block }), className)}
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 className="animate-spin" aria-hidden />
          <span className="sr-only">Working…</span>
          <span aria-hidden className="contents">
            {children}
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  );
});
