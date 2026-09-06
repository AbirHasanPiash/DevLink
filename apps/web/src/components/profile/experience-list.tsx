import { EMPLOYMENT_TYPE_LABELS, type Experience } from '@devlink/contracts';
import { Badge } from '@/components/ui/badge';
import { dateRange } from '@/lib/utils/format';

/** A vertical timeline — the shape people already expect for work history. */
export function ExperienceList({ experiences }: { experiences: Experience[] }) {
  return (
    <ol className="relative space-y-6 border-l border-hairline pl-6">
      {experiences.map((experience) => (
        <li key={experience.id} className="relative">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[1.8125rem] size-2.5 rounded-full border-2 border-canvas bg-hairline-strong"
            style={experience.isCurrent ? { backgroundColor: 'var(--accent)' } : undefined}
          />

          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h3 className="text-[0.9375rem] font-semibold tracking-tight text-ink">
              {experience.title}
            </h3>
            <span className="text-sm text-ink-muted">· {experience.company}</span>
            {experience.isCurrent && (
              <Badge variant="accent" size="sm">
                Current
              </Badge>
            )}
          </div>

          <p className="mt-0.5 text-xs text-ink-subtle">
            {dateRange(experience.startDate, experience.endDate, experience.isCurrent)}
            <span aria-hidden> · </span>
            {EMPLOYMENT_TYPE_LABELS[experience.employmentType]}
            {experience.location && (
              <>
                <span aria-hidden> · </span>
                {experience.location}
              </>
            )}
          </p>

          {experience.description && (
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-ink-muted">
              {experience.description}
            </p>
          )}

          {experience.technologies.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {experience.technologies.map((tech) => (
                <Badge key={tech} size="sm" variant="outline">
                  {tech}
                </Badge>
              ))}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
