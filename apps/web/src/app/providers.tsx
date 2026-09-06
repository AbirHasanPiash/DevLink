'use client';

import type { AuthUser } from '@devlink/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { ApiRequestError } from '@/lib/api/errors';
import { SessionProvider } from '@/lib/auth/session';
import { TooltipProvider } from '@/components/ui/tooltip';

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The server already rendered this data; do not immediately refetch it.
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          // Retrying a 4xx just repeats the same mistake.
          if (error instanceof ApiRequestError && error.statusCode < 500) return false;
          return failureCount < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

export function Providers({
  children,
  initialUser,
}: {
  children: ReactNode;
  initialUser: AuthUser | null;
}) {
  // One client per browser tab, created lazily so it is never shared between
  // requests on the server.
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
        <SessionProvider initialUser={initialUser}>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster
            position="bottom-right"
            closeButton
            toastOptions={{
              classNames: {
                toast:
                  'group rounded-xl border border-hairline bg-surface-raised text-ink shadow-[var(--shadow-pop)]',
                description: 'text-ink-muted',
                actionButton: 'bg-accent text-accent-ink',
              },
            }}
          />
        </SessionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
