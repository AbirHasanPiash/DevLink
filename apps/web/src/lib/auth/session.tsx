'use client';

import type { AuthUser } from '@devlink/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { endpoints } from '../api/endpoints';
import { queryKeys } from '../api/query-keys';

interface SessionContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * The signed-in developer, shared across the client tree.
 *
 * The server already resolved the session while rendering (cookies are
 * forwarded to the API), so `initialUser` seeds the cache and the first paint
 * is correct — no flash of "Sign in" for someone who is signed in.
 */
export function SessionProvider({
  children,
  initialUser,
}: {
  children: ReactNode;
  initialUser: AuthUser | null;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.session,
    queryFn: async () => {
      try {
        return (await endpoints.auth.me()).data;
      } catch {
        return null;
      }
    },
    initialData: initialUser,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: true,
  });

  const signOutMutation = useMutation({
    mutationFn: () => endpoints.auth.logout(),
    onSettled: () => {
      queryClient.setQueryData(queryKeys.session, null);
      // Everything cached was fetched as the previous user.
      void queryClient.invalidateQueries();
      router.refresh();
    },
  });

  const signOut = useCallback(async () => {
    await signOutMutation.mutateAsync();
  }, [signOutMutation]);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.session });
    router.refresh();
  }, [queryClient, router]);

  const value = useMemo<SessionContextValue>(
    () => ({
      user: data ?? null,
      isLoading,
      isAuthenticated: Boolean(data),
      signOut,
      refresh,
    }),
    [data, isLoading, signOut, refresh],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside <SessionProvider>');
  return context;
}
