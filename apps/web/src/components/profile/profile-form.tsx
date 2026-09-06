'use client';

import {
  UpdateProfileSchema,
  type DeveloperProfile,
  type UpdateProfileInput,
} from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { queryKeys } from '@/lib/api/query-keys';

/** Empty strings from the form mean "clear this field", which the API models as null. */
const emptyToNull = (value: string | undefined) =>
  value === undefined || value.trim() === '' ? null : value.trim();

export function ProfileForm({ profile }: { profile: DeveloperProfile }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const form = useForm<UpdateProfileInput>({
    resolver: zodResolver(UpdateProfileSchema),
    defaultValues: {
      name: profile.name,
      headline: profile.headline ?? '',
      bio: profile.bio ?? '',
      location: profile.location ?? '',
      websiteUrl: profile.websiteUrl ?? '',
      githubUrl: profile.githubUrl ?? '',
      linkedinUrl: profile.linkedinUrl ?? '',
      twitterUrl: profile.twitterUrl ?? '',
      availableForWork: profile.availableForWork,
    },
  });

  const save = useMutation({
    mutationFn: (values: UpdateProfileInput) =>
      endpoints.developers.updateProfile({
        name: values.name,
        headline: emptyToNull(values.headline as string | undefined) ?? undefined,
        bio: emptyToNull(values.bio as string | undefined) ?? undefined,
        location: emptyToNull(values.location as string | undefined) ?? undefined,
        websiteUrl: emptyToNull(values.websiteUrl as string | undefined),
        githubUrl: emptyToNull(values.githubUrl as string | undefined),
        linkedinUrl: emptyToNull(values.linkedinUrl as string | undefined),
        twitterUrl: emptyToNull(values.twitterUrl as string | undefined),
        availableForWork: values.availableForWork,
      }),
    onSuccess: () => {
      toast.success('Profile saved');
      void queryClient.invalidateQueries({ queryKey: queryKeys.developers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.session });
      router.refresh();
    },
    onError: (error) => {
      if (isApiError(error)) {
        for (const [field, message] of Object.entries(error.fieldErrors())) {
          form.setError(field as keyof UpdateProfileInput, { message });
        }
      }
      toast.error('Could not save your profile', { description: errorMessage(error) });
    },
  });

  // `useWatch` subscribes to one field instead of re-rendering on every
  // keystroke anywhere in the form.
  const bio = useWatch({ control: form.control, name: 'bio' }) ?? '';

  return (
    <form
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="space-y-5"
      noValidate
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          {...form.register('name')}
          label="Name"
          error={form.formState.errors.name?.message}
        />
        <Input
          {...form.register('location')}
          label="Location"
          placeholder="Lagos, Nigeria"
          error={form.formState.errors.location?.message}
        />
      </div>

      <Input
        {...form.register('headline')}
        label="Headline"
        placeholder="Backend engineer — Postgres, Node, and boring reliable systems"
        hint="Shown under your name, and next to every post you write."
        error={form.formState.errors.headline?.message}
      />

      <Textarea
        {...form.register('bio')}
        label="Bio"
        rows={4}
        placeholder="What you work on, what you are curious about, what you would happily argue about."
        error={form.formState.errors.bio?.message}
        aside={<span className="text-xs text-ink-subtle tabular-nums">{bio.length}/600</span>}
      />

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="sr-only">Links</legend>
        <Input
          {...form.register('websiteUrl')}
          label="Website"
          placeholder="https://ada.dev"
          inputMode="url"
          error={form.formState.errors.websiteUrl?.message}
        />
        <Input
          {...form.register('githubUrl')}
          label="GitHub"
          placeholder="https://github.com/ada"
          inputMode="url"
          error={form.formState.errors.githubUrl?.message}
        />
        <Input
          {...form.register('linkedinUrl')}
          label="LinkedIn"
          placeholder="https://linkedin.com/in/ada"
          inputMode="url"
          error={form.formState.errors.linkedinUrl?.message}
        />
        <Input
          {...form.register('twitterUrl')}
          label="X"
          placeholder="https://x.com/ada"
          inputMode="url"
          error={form.formState.errors.twitterUrl?.message}
        />
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-hairline bg-surface p-4 transition-colors hover:border-hairline-strong">
        <input
          type="checkbox"
          {...form.register('availableForWork')}
          className="mt-0.5 size-4 accent-[var(--accent)]"
        />
        <span>
          <span className="block text-sm font-medium text-ink">Open to work</span>
          <span className="block text-xs text-ink-muted">
            Adds a badge to your profile and lets people filter the directory for you.
          </span>
        </span>
      </label>

      <div className="flex justify-end border-t border-hairline pt-5">
        <Button type="submit" loading={save.isPending}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
