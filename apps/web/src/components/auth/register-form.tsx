'use client';

import { RegisterSchema, type RegisterInput } from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AtSign, Check, KeyRound, Loader2, User, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { useSession } from '@/lib/auth/session';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { cn } from '@/lib/utils/cn';

/** Live checklist so the password rules are visible before submitting. */
const RULES = [
  { label: 'At least 10 characters', test: (value: string) => value.length >= 10 },
  {
    label: 'An upper and a lower case letter',
    test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value),
  },
  { label: 'A number', test: (value: string) => /\d/.test(value) },
];

export function RegisterForm() {
  const router = useRouter();
  const { refresh } = useSession();

  const form = useForm<RegisterInput>({
    resolver: zodResolver(RegisterSchema),
    defaultValues: { name: '', username: '', email: '', password: '', headline: '' },
    mode: 'onBlur',
  });

  // Subscribing per field keeps the rest of the form from re-rendering on
  // every keystroke.
  const username = useWatch({ control: form.control, name: 'username' }) ?? '';
  const password = useWatch({ control: form.control, name: 'password' }) ?? '';
  const debouncedUsername = useDebouncedValue(username.trim().toLowerCase(), 400);

  // Tell people a handle is taken while they are still typing it, not after
  // they submit a full form.
  const availability = useQuery({
    queryKey: ['username-availability', debouncedUsername],
    enabled: debouncedUsername.length >= 3 && !form.formState.errors.username,
    staleTime: 60_000,
    queryFn: async () => (await endpoints.auth.availability('username', debouncedUsername)).data,
  });

  const register = useMutation({
    mutationFn: (values: RegisterInput) => endpoints.auth.register(values),
    onSuccess: async (response) => {
      toast.success(`Welcome to DevLink, ${response.data.user.name.split(' ')[0]}`, {
        description: 'Add a few skills to your profile so people know what you work on.',
      });
      await refresh();
      router.push('/settings');
    },
    onError: (error) => {
      if (isApiError(error)) {
        const fields = error.fieldErrors();
        for (const [field, message] of Object.entries(fields)) {
          form.setError(field as keyof RegisterInput, { message });
        }
        if (Object.keys(fields).length > 0) return;
      }
      toast.error('Could not create your account', { description: errorMessage(error) });
    },
  });

  const usernameStatus =
    debouncedUsername.length < 3 || form.formState.errors.username
      ? null
      : availability.isFetching
        ? 'checking'
        : availability.data?.available
          ? 'free'
          : availability.data
            ? 'taken'
            : null;

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Already have one?{' '}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>

      <form
        onSubmit={form.handleSubmit((values) => register.mutate(values))}
        className="mt-6 space-y-4"
        noValidate
      >
        <Input
          {...form.register('name')}
          label="Name"
          placeholder="Ada Okonkwo"
          autoComplete="name"
          autoFocus
          leadingIcon={<User className="size-4" />}
          error={form.formState.errors.name?.message}
        />

        <Input
          {...form.register('username')}
          label="Username"
          placeholder="ada"
          autoComplete="username"
          spellCheck={false}
          hint="Your profile will live at /developers/your-username"
          leadingIcon={<AtSign className="size-4" />}
          error={
            form.formState.errors.username?.message ??
            (usernameStatus === 'taken' ? 'That username is taken' : undefined)
          }
          aside={
            usernameStatus && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-xs font-medium',
                  usernameStatus === 'free' && 'text-positive',
                  usernameStatus === 'taken' && 'text-negative',
                  usernameStatus === 'checking' && 'text-ink-subtle',
                )}
              >
                {usernameStatus === 'checking' && <Loader2 className="size-3 animate-spin" />}
                {usernameStatus === 'free' && <Check className="size-3" />}
                {usernameStatus === 'taken' && <X className="size-3" />}
                {usernameStatus === 'free'
                  ? 'Available'
                  : usernameStatus === 'taken'
                    ? 'Taken'
                    : 'Checking'}
              </span>
            )
          }
        />

        <Input
          {...form.register('email')}
          type="email"
          label="Email"
          placeholder="ada@devlink.dev"
          autoComplete="email"
          leadingIcon={<AtSign className="size-4" />}
          error={form.formState.errors.email?.message}
        />

        <div>
          <Input
            {...form.register('password')}
            type="password"
            label="Password"
            placeholder="••••••••••"
            autoComplete="new-password"
            leadingIcon={<KeyRound className="size-4" />}
            error={form.formState.errors.password?.message}
          />
          <ul className="mt-2 space-y-1">
            {RULES.map((rule) => {
              const met = rule.test(password);
              return (
                <li
                  key={rule.label}
                  className={cn(
                    'flex items-center gap-1.5 text-xs transition-colors',
                    met ? 'text-positive' : 'text-ink-subtle',
                  )}
                >
                  <Check className={cn('size-3', !met && 'opacity-30')} />
                  {rule.label}
                </li>
              );
            })}
          </ul>
        </div>

        <Input
          {...form.register('headline')}
          label="Headline"
          hint="Optional — one line about what you work on."
          placeholder="Backend engineer, mostly Go and Postgres"
          error={form.formState.errors.headline?.message}
        />

        <Button
          type="submit"
          block
          loading={register.isPending}
          disabled={usernameStatus === 'taken'}
        >
          Create account
        </Button>

        <p className="text-center text-xs leading-relaxed text-ink-subtle">
          By joining you agree to be reasonable in the comments.
        </p>
      </form>
    </div>
  );
}
