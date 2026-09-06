import { SKILL_LEVEL_LABELS, type Skill } from '@devlink/contracts';
import { cn } from '@/lib/utils/cn';

const LEVEL_FILL: Record<Skill['level'], number> = {
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  EXPERT: 4,
};

/**
 * A skill is more useful with a level attached than as a bare word, so each one
 * shows a four-step meter plus years of experience where the developer gave it.
 */
export function SkillList({ skills }: { skills: Skill[] }) {
  return (
    <ul className="grid gap-2.5 sm:grid-cols-2">
      {skills.map((skill) => (
        <li
          key={skill.id}
          className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface px-3 py-2.5"
        >
          <span className="min-w-0">
            <span className="block truncate text-[0.875rem] font-medium text-ink">
              {skill.name}
            </span>
            <span className="block text-xs text-ink-subtle">
              {SKILL_LEVEL_LABELS[skill.level]}
              {skill.yearsOfExperience !== null && ` · ${skill.yearsOfExperience} yr`}
              {skill.yearsOfExperience !== null && skill.yearsOfExperience !== 1 && 's'}
            </span>
          </span>

          <span
            className="flex shrink-0 gap-0.5"
            role="img"
            aria-label={`${SKILL_LEVEL_LABELS[skill.level]} level`}
          >
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={cn(
                  'h-4 w-1 rounded-full transition-colors',
                  step <= LEVEL_FILL[skill.level] ? 'bg-accent' : 'bg-hairline',
                )}
              />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
