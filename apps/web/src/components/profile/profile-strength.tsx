import type { DeveloperProfile } from '@devlink/contracts';
import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/**
 * A completeness meter.
 *
 * An empty profile is the single biggest reason a developer directory feels
 * dead, and "add a headline" is far more actionable than a blank page. Each
 * step is worth an explicit weight so the number means something.
 */
export function ProfileStrength({ profile }: { profile: DeveloperProfile }) {
  const steps = [
    { label: 'Add a headline', done: Boolean(profile.headline), weight: 20 },
    { label: 'Write a short bio', done: Boolean(profile.bio), weight: 15 },
    { label: 'List at least 3 skills', done: profile.skills.length >= 3, weight: 25 },
    { label: 'Add a role to your history', done: profile.experiences.length >= 1, weight: 25 },
    {
      label: 'Link a site or profile',
      done: Boolean(profile.githubUrl ?? profile.websiteUrl ?? profile.linkedinUrl),
      weight: 15,
    },
  ];

  const score = steps.reduce((total, step) => total + (step.done ? step.weight : 0), 0);
  const complete = score === 100;

  return (
    <div className="rounded-xl border border-hairline bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Profile strength</h2>
        <span
          className={cn(
            'text-sm font-semibold tabular-nums',
            complete ? 'text-positive' : 'text-ink-muted',
          )}
        >
          {score}%
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Profile completeness"
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-sunken"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            complete ? 'bg-positive' : 'bg-accent',
          )}
          style={{ width: `${score}%` }}
        />
      </div>

      {complete ? (
        <p className="mt-3 text-[0.8125rem] text-ink-muted">
          Your profile is complete. People can tell what you work on at a glance.
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {steps.map((step) => (
            <li
              key={step.label}
              className={cn(
                'flex items-center gap-2 text-[0.8125rem]',
                step.done ? 'text-ink-subtle line-through' : 'text-ink-muted',
              )}
            >
              {step.done ? (
                <Check className="size-3.5 shrink-0 text-positive" />
              ) : (
                <Circle className="size-3.5 shrink-0 text-hairline-strong" />
              )}
              {step.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
