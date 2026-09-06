'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { Button } from './button';

/**
 * Shows what actually went wrong, plus the request id — so a user reporting a
 * problem can hand us the one string that finds it in the logs.
 */
export function ErrorState({
  error,
  onRetry,
  title = 'That did not load',
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const requestId = isApiError(error) ? error.requestId : undefined;

  return (
    <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-negative/20 bg-negative/10 text-negative">
        <AlertTriangle className="size-5" />
      </div>
      <p className="text-[0.9375rem] font-semibold text-ink">{title}</p>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">
        {errorMessage(error)}
      </p>
      {requestId && (
        <p className="mt-3 font-mono text-[0.6875rem] text-ink-subtle">Request {requestId}</p>
      )}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          <RefreshCw />
          Try again
        </Button>
      )}
    </div>
  );
}
