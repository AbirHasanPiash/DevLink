'use client';

import {
  CreateSkillSchema,
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  type Skill,
} from '@devlink/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { queryKeys } from '@/lib/api/query-keys';

type SkillInput = z.input<typeof CreateSkillSchema>;
type SkillOutput = z.output<typeof CreateSkillSchema>;

export function SkillsEditor({ initialSkills }: { initialSkills: Skill[] }) {
  const queryClient = useQueryClient();

  const skills = useQuery({
    queryKey: queryKeys.developers.skills(),
    queryFn: async () => (await endpoints.developers.skills.list()).data,
    initialData: initialSkills,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.developers.all });
  };

  const form = useForm<SkillInput, unknown, SkillOutput>({
    resolver: zodResolver(CreateSkillSchema),
    defaultValues: { name: '', level: 'INTERMEDIATE' },
  });

  const add = useMutation({
    mutationFn: (values: SkillOutput) => endpoints.developers.skills.create(values),
    onSuccess: () => {
      form.reset({ name: '', level: 'INTERMEDIATE', yearsOfExperience: undefined });
      invalidate();
    },
    onError: (error) => {
      if (isApiError(error)) {
        const fields = error.fieldErrors();
        for (const [field, message] of Object.entries(fields)) {
          form.setError(field as keyof SkillInput, { message });
        }
        if (Object.keys(fields).length > 0) return;
      }
      toast.error('Could not add that skill', { description: errorMessage(error) });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, level }: { id: string; level: Skill['level'] }) =>
      endpoints.developers.skills.update(id, { level }),
    onSuccess: invalidate,
    onError: (error) => toast.error('Could not update', { description: errorMessage(error) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => endpoints.developers.skills.remove(id),
    onSuccess: invalidate,
    onError: (error) => toast.error('Could not remove', { description: errorMessage(error) }),
  });

  const reorder = useMutation({
    mutationFn: (skillIds: string[]) => endpoints.developers.skills.reorder({ skillIds }),
    onMutate: async (skillIds) => {
      // Move the row immediately; the request only confirms it.
      await queryClient.cancelQueries({ queryKey: queryKeys.developers.skills() });
      const previous = queryClient.getQueryData<Skill[]>(queryKeys.developers.skills());
      if (previous) {
        const byId = new Map(previous.map((skill) => [skill.id, skill]));
        queryClient.setQueryData(
          queryKeys.developers.skills(),
          skillIds.map((id) => byId.get(id)).filter(Boolean),
        );
      }
      return { previous };
    },
    onError: (error, _ids, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.developers.skills(), context.previous);
      }
      toast.error('Could not reorder', { description: errorMessage(error) });
    },
    onSettled: invalidate,
  });

  const move = (index: number, direction: -1 | 1) => {
    const list = skills.data ?? [];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;

    const next = [...list];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    reorder.mutate(next.map((skill) => skill.id));
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={form.handleSubmit((values) => add.mutate(values))}
        className="grid gap-3 rounded-xl border border-hairline bg-surface p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
        noValidate
      >
        <Input
          {...form.register('name')}
          label="Skill"
          placeholder="PostgreSQL"
          error={form.formState.errors.name?.message}
        />
        <Select {...form.register('level')} label="Level" className="sm:w-40">
          {SKILL_LEVELS.map((level) => (
            <option key={level} value={level}>
              {SKILL_LEVEL_LABELS[level]}
            </option>
          ))}
        </Select>
        <Input
          {...form.register('yearsOfExperience')}
          type="number"
          min={0}
          max={60}
          label="Years"
          placeholder="5"
          className="sm:w-24"
          error={form.formState.errors.yearsOfExperience?.message}
        />
        <Button type="submit" loading={add.isPending}>
          <Plus />
          Add
        </Button>
      </form>

      {skills.isPending ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : (skills.data ?? []).length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline-strong px-4 py-6 text-center text-sm text-ink-muted">
          No skills yet. Add the three or four you would actually want to be asked about.
        </p>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
          {(skills.data ?? []).map((skill, index) => (
            <li key={skill.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{skill.name}</span>
                {skill.yearsOfExperience !== null && (
                  <span className="text-xs text-ink-subtle">
                    {skill.yearsOfExperience} {skill.yearsOfExperience === 1 ? 'year' : 'years'}
                  </span>
                )}
              </span>

              <Select
                value={skill.level}
                aria-label={`Level for ${skill.name}`}
                onChange={(event) =>
                  update.mutate({ id: skill.id, level: event.target.value as Skill['level'] })
                }
                className="h-8 w-36 py-0 text-xs"
              >
                {SKILL_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {SKILL_LEVEL_LABELS[level]}
                  </option>
                ))}
              </Select>

              <div className="flex items-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${skill.name} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${skill.name} down`}
                  disabled={index === (skills.data ?? []).length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${skill.name}`}
                  className="text-negative hover:bg-negative/10"
                  onClick={() => remove.mutate(skill.id)}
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
