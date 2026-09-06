'use client';

import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

const DEMO = { identifier: 'ada@devlink.dev', password: 'Passw0rd!Dev' };

/**
 * The seeded dataset ships with real accounts. Surfacing one here means a
 * reviewer can be inside the product in one click instead of registering first.
 * Rendered only outside production.
 */
export function DemoAccountHint({
  onUse,
}: {
  onUse: (identifier: string, password: string) => void;
}) {
  if (process.env.NODE_ENV === 'production') return null;

  return (
    <div className="mt-6 rounded-xl border border-dashed border-hairline-strong bg-surface-sunken p-4">
      <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-ink">
        <Sparkles className="size-3.5 text-accent" />
        Trying DevLink out?
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        The seeded database includes ten developers. Sign in as{' '}
        <code className="rounded bg-surface px-1 py-0.5 font-mono text-[0.6875rem]">
          {DEMO.identifier}
        </code>{' '}
        — every seeded account shares the password{' '}
        <code className="rounded bg-surface px-1 py-0.5 font-mono text-[0.6875rem]">
          {DEMO.password}
        </code>
        .
      </p>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() => onUse(DEMO.identifier, DEMO.password)}
      >
        Sign in as Ada
      </Button>
    </div>
  );
}
