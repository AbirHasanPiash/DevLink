'use client';

import {
  CreateExperienceSchema,
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPE_LABELS,
  type Experience,
} from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { queryKeys } from '@/lib/api/query-keys';
import { dateRange } from '@/lib/utils/format';

/**
 * Several fields carry zod defaults, so the shape the form holds and the shape
 * validation produces are different types — react-hook-form's three generics
 * model exactly that.
 */
type ExperienceInput = z.input<typeof CreateExperienceSchema>;
type ExperienceOutput = z.output<typeof CreateExperienceSchema>;

const EMPTY: ExperienceInput = {
  title: '',
  company: '',
  employmentType: 'FULL_TIME',
  startDate: '',
  endDate: null,
  isCurrent: true,
  technologies: [],
};

export function ExperiencesEditor({ initialExperiences }: { initialExperiences: Experience[] }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Experience | null>(null);
  const [adding, setAdding] = useState(false);

  const experiences = useQuery({
    queryKey: queryKeys.developers.experiences(),
    queryFn: async () => (await endpoints.developers.experiences.list()).data,
    initialData: initialExperiences,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.developers.all });
  };

  const remove = useMutation({
    mutationFn: (id: string) => endpoints.developers.experiences.remove(id),
    onSuccess: () => {
      toast.success('Role removed');
      invalidate();
    },
    onError: (error) => toast.error('Could not remove', { description: errorMessage(error) }),
  });

  const closeForm = () => {
    setAdding(false);
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      {(adding || editing) && (
        <ExperienceForm
          experience={editing}
          onDone={() => {
            closeForm();
            invalidate();
          }}
          onCancel={closeForm}
        />
      )}

      {!adding && !editing && (
        <Button type="button" variant="secondary" onClick={() => setAdding(true)}>
          <Plus />
          Add a role
        </Button>
      )}

      {experiences.isPending ? (
        <Skeleton className="h-32 rounded-xl" />
      ) : (experiences.data ?? []).length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline-strong px-4 py-6 text-center text-sm text-ink-muted">
          No roles yet. Even one, with a sentence about what you actually shipped, makes a profile
          worth reading.
        </p>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
          {(experiences.data ?? []).map((experience) => (
            <li key={experience.id} className="flex items-start gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">
                  {experience.title} <span className="text-ink-muted">· {experience.company}</span>
                </p>
                <p className="text-xs text-ink-subtle">
                  {dateRange(experience.startDate, experience.endDate, experience.isCurrent)}
                  <span aria-hidden> · </span>
                  {EMPLOYMENT_TYPE_LABELS[experience.employmentType]}
                </p>
              </div>

              <div className="flex shrink-0 gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Edit ${experience.title}`}
                  onClick={() => {
                    setAdding(false);
                    setEditing(experience);
                  }}
                >
                  <Pencil />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${experience.title}`}
                  className="text-negative hover:bg-negative/10"
                  onClick={() => remove.mutate(experience.id)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ExperienceForm({
  experience,
  onDone,
  onCancel,
}: {
  experience: Experience | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  // Technologies are edited as one comma-separated field, which is a UI concern
  // rather than part of the contract, so it lives outside the form schema.
  const [technologiesText, setTechnologiesText] = useState(
    experience?.technologies.join(', ') ?? '',
  );

  const form = useForm<ExperienceInput, unknown, ExperienceOutput>({
    resolver: zodResolver(CreateExperienceSchema),
    defaultValues: experience
      ? {
          title: experience.title,
          company: experience.company,
          employmentType: experience.employmentType,
          location: experience.location ?? '',
          startDate: experience.startDate,
          endDate: experience.endDate,
          isCurrent: experience.isCurrent,
          description: experience.description ?? '',
          technologies: experience.technologies,
        }
      : EMPTY,
  });

  const isCurrent = useWatch({ control: form.control, name: 'isCurrent' }) ?? false;

  const save = useMutation({
    mutationFn: (values: ExperienceOutput) => {
      const technologies = technologiesText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20);

      const payload = {
        title: values.title,
        company: values.company,
        employmentType: values.employmentType,
        location: values.location || undefined,
        startDate: values.startDate,
        endDate: values.isCurrent ? null : values.endDate || null,
        isCurrent: values.isCurrent,
        description: values.description || undefined,
        technologies,
      };

      return experience
        ? endpoints.developers.experiences.update(experience.id, payload)
        : endpoints.developers.experiences.create(payload);
    },
    onSuccess: () => {
      toast.success(experience ? 'Role updated' : 'Role added');
      onDone();
    },
    onError: (error) => {
      if (isApiError(error)) {
        const fields = error.fieldErrors();
        for (const [field, message] of Object.entries(fields)) {
          form.setError(field as keyof ExperienceInput, { message });
        }
        if (Object.keys(fields).length > 0) return;
      }
      toast.error('Could not save', { description: errorMessage(error) });
    },
  });

  return (
    <form
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="space-y-4 rounded-xl border border-accent/25 bg-accent-soft/40 p-4"
      noValidate
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">
          {experience ? 'Edit role' : 'Add a role'}
        </h3>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onCancel} aria-label="Cancel">
          <X />
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          {...form.register('title')}
          label="Title"
          placeholder="Staff Backend Engineer"
          error={form.formState.errors.title?.message}
        />
        <Input
          {...form.register('company')}
          label="Company"
          placeholder="Paystack"
          error={form.formState.errors.company?.message}
        />
        <Select {...form.register('employmentType')} label="Type">
          {EMPLOYMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {EMPLOYMENT_TYPE_LABELS[type]}
            </option>
          ))}
        </Select>
        <Input
          {...form.register('location')}
          label="Location"
          placeholder="Remote — EU"
          error={form.formState.errors.location?.message}
        />
        <Input
          {...form.register('startDate')}
          type="date"
          label="Start date"
          error={form.formState.errors.startDate?.message}
        />
        <Input
          {...form.register('endDate', {
            // An empty date input is "", which fails the ISO format check before
            // the cross-field rule gets a chance to say it is not needed.
            setValueAs: (value: string) => (value === '' ? null : value),
          })}
          type="date"
          label="End date"
          disabled={isCurrent}
          hint={isCurrent ? 'Not needed for a current role' : undefined}
          error={form.formState.errors.endDate?.message}
        />
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          {...form.register('isCurrent')}
          className="size-4 accent-[var(--accent)]"
        />
        I currently work here
      </label>

      <Textarea
        {...form.register('description')}
        label="What you did"
        rows={3}
        placeholder="One or two sentences about what you owned and what changed because of it."
        error={form.formState.errors.description?.message}
      />

      <Input
        value={technologiesText}
        onChange={(event) => setTechnologiesText(event.target.value)}
        label="Technologies"
        placeholder="PostgreSQL, TypeScript, NestJS"
        hint="Comma separated."
      />

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={save.isPending}>
          {experience ? 'Save changes' : 'Add role'}
        </Button>
      </div>
    </form>
  );
}
