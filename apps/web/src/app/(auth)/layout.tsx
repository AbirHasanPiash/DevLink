import { Quote } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/layout/logo';

/**
 * A split layout for sign-in and sign-up: the form on the left, and on wide
 * screens a panel that says what the product is for. Nobody creates an account
 * for an empty form.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[calc(100dvh-3.5rem)] lg:grid-cols-2">
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </div>

      <aside className="relative hidden overflow-hidden border-l border-hairline bg-surface-sunken lg:flex lg:items-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(var(--ink) 1px, transparent 1px), linear-gradient(90deg, var(--ink) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-accent/20 blur-3xl"
        />

        <div className="relative mx-auto max-w-md px-12">
          <Link href="/" className="mb-8 inline-flex items-center gap-2.5">
            <Logo className="size-9" />
            <span className="text-lg font-semibold tracking-tight text-ink">DevLink</span>
          </Link>

          <h2 className="text-2xl leading-tight font-semibold tracking-tight text-balance text-ink">
            Where developers write, argue and get better.
          </h2>
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-muted">
            Publish what you learned the hard way. Get comments from people who have hit the same
            wall. Keep a profile that shows what you can actually do.
          </p>

          <figure className="mt-8 rounded-xl border border-hairline bg-surface p-5">
            <Quote className="size-4 text-accent" />
            <blockquote className="mt-2.5 text-sm leading-relaxed text-ink-muted">
              “The best answer I ever got to a hard database question came from a comment thread,
              not a search engine.”
            </blockquote>
          </figure>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-hairline pt-6">
            {[
              ['Ranked', 'by discussion'],
              ['Threaded', 'conversations'],
              ['Profiles', 'worth reading'],
            ].map(([term, detail]) => (
              <div key={term}>
                <dt className="text-sm font-semibold text-ink">{term}</dt>
                <dd className="text-xs text-ink-subtle">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  );
}
