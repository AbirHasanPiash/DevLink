import type { DeveloperListItem } from '@devlink/contracts';
import { BriefcaseBusiness, MapPin } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { compactNumber } from '@/lib/utils/format';

export function DeveloperCard({ developer }: { developer: DeveloperListItem }) {
  return (
    <article className="group relative flex h-full flex-col rounded-xl border border-hairline bg-surface p-5 transition-colors hover:border-hairline-strong">
      <div className="flex items-start gap-3">
        <Avatar
          name={developer.name}
          username={developer.username}
          src={developer.avatarUrl}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[0.9375rem] font-semibold tracking-tight text-ink">
            <Link
              href={`/developers/${developer.username}`}
              className="before:absolute before:inset-0"
            >
              {developer.name}
            </Link>
          </h3>
          <p className="truncate text-[0.8125rem] text-ink-subtle">@{developer.username}</p>
          {developer.availableForWork && (
            <Badge variant="positive" size="sm" className="mt-1.5">
              <BriefcaseBusiness />
              Open to work
            </Badge>
          )}
        </div>
      </div>

      {developer.headline && (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-ink-muted">
          {developer.headline}
        </p>
      )}

      {developer.topSkills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {developer.topSkills.map((skill) => (
            <Badge key={skill.id} size="sm">
              {skill.name}
            </Badge>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-ink-subtle">
        <span title="Sum of this developer's post scores">
          <strong className="font-semibold text-ink tabular-nums">
            {compactNumber(developer.stats.reputation)}
          </strong>{' '}
          rep
        </span>
        <span aria-hidden>·</span>
        <span>
          <strong className="font-semibold text-ink tabular-nums">
            {compactNumber(developer.stats.postCount)}
          </strong>{' '}
          posts
        </span>
        {developer.location && (
          <span className="ml-auto inline-flex items-center gap-1 truncate">
            <MapPin className="size-3" />
            {developer.location}
          </span>
        )}
      </div>
    </article>
  );
}
