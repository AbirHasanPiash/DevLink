'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/error-state';

/**
 * Route-level error boundary. Next.js hands us a `digest` in production instead
 * of the message, which is exactly the identifier to quote in a bug report.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[DevLink] route error', error);
  }, [error]);

  return (
    <div className="container-page flex min-h-[60dvh] items-center justify-center">
      <div className="text-center">
        <ErrorState error={error} onRetry={reset} title="This page did not load" />
        {error.digest && (
          <p className="font-mono text-[0.6875rem] text-ink-subtle">Digest {error.digest}</p>
        )}
      </div>
    </div>
  );
}
