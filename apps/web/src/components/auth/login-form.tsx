'use client';

import { LoginSchema, type LoginInput } from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AtSign, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { useSession } from '@/lib/auth/session';
import { DemoAccountHint } from './demo-hint';

export function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const { refresh } = useSession();

  const form = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const login = useMutation({
    mutationFn: (values: LoginInput) => endpoints.auth.login(values),
    onSuccess: async (response) => {
      toast.success(`Welcome back, ${response.data.user.name.split(' ')[0]}`);
      await refresh();
      router.push(redirectTo && redirectTo.startsWith('/') ? redirectTo : '/');
    },
    onError: (error) => {
      // Field-level errors from the API map straight onto the form.
      if (isApiError(error)) {
        for (const [field, message] of Object.entries(error.fieldErrors())) {
          form.setError(field as keyof LoginInput, { message });
        }
        if (error.statusCode === 401) {
          form.setError('password', { message: 'Incorrect email/username or password' });
          return;
        }
      }
      toast.error('Could not sign in', { description: errorMessage(error) });
    },
  });

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-ink-muted">
        New here?{' '}
        <Link href="/register" className="font-medium text-accent hover:underline">
          Create an account
        </Link>
      </p>

      <form
        onSubmit={form.handleSubmit((values) => login.mutate(values))}
        className="mt-6 space-y-4"
        noValidate
      >
        <Input
          {...form.register('identifier')}
          label="Email or username"
          placeholder="ada@devlink.dev"
          autoComplete="username"
          autoFocus
          leadingIcon={<AtSign className="size-4" />}
          error={form.formState.errors.identifier?.message}
        />

        <Input
          {...form.register('password')}
          type="password"
          label="Password"
          placeholder="••••••••••"
          autoComplete="current-password"
          leadingIcon={<KeyRound className="size-4" />}
          error={form.formState.errors.password?.message}
        />

        <Button type="submit" block loading={login.isPending}>
          Sign in
        </Button>
      </form>

      <DemoAccountHint
        onUse={(identifier, password) => {
          form.setValue('identifier', identifier);
          form.setValue('password', password);
          login.mutate({ identifier, password });
        }}
      />
    </div>
  );
}
