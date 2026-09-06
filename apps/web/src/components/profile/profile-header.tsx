import type { DeveloperProfile } from '@devlink/contracts';
import { BriefcaseBusiness, CalendarDays, Globe, MapPin, Settings } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { GitHubIcon, LinkedInIcon, XIcon } from '@/components/ui/brand-icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { compactNumber, fullDate } from '@/lib/utils/format';

const LINKS = [
  { key: 'websiteUrl', icon: Globe, label: 'Website' },
  { key: 'githubUrl', icon: GitHubIcon, label: 'GitHub' },
  { key: 'linkedinUrl', icon: LinkedInIcon, label: 'LinkedIn' },
  { key: 'twitterUrl', icon: XIcon, label: 'X' },
] as const;

export function ProfileHeader({ profile }: { profile: DeveloperProfile }) {
  return (
    <header className="relative overflow-hidden rounded-xl border border-hairline bg-surface">
      <div
        aria-hidden
        className="h-20 bg-gradient-to-r from-accent/25 via-accent/10 to-transparent"
      />

      <div className="px-5 pb-5">
        <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
          <Avatar
            name={profile.name}
            username={profile.username}
            src={profile.avatarUrl}
            size="xl"
            className="ring-4 ring-surface"
          />

          <div className="flex flex-wrap gap-2">
            {profile.isSelf && (
              <Button variant="secondary" size="sm" asChild>
                <Link href="/settings">
                  <Settings />
                  Edit profile
                </Link>
              </Button>
            )}
            {LINKS.map(({ key, icon: Icon, label }) => {
              const href = profile[key];
              if (!href) return null;
              return (
                <Button key={key} variant="ghost" size="icon-sm" asChild>
                  <a href={href} target="_blank" rel="noreferrer noopener" aria-label={label}>
                    <Icon />
                  </a>
                </Button>
              );
            })}
          </div>
        </div>

        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">{profile.name}</h1>
            {profile.availableForWork && (
              <Badge variant="positive" size="sm">
                <BriefcaseBusiness />
                Open to work
              </Badge>
            )}
          </div>
          <p className="text-sm text-ink-subtle">@{profile.username}</p>

          {profile.headline && (
            <p className="mt-2 text-[0.9375rem] text-ink-muted">{profile.headline}</p>
          )}
          {profile.bio && (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed whitespace-pre-line text-ink-muted">
              {profile.bio}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.8125rem] text-ink-subtle">
            {profile.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5" />
                {profile.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              Joined {fullDate(profile.createdAt)}
            </span>
          </div>
        </div>

        <dl className="mt-5 flex flex-wrap gap-6 border-t border-hairline pt-4">
          {[
            ['Reputation', profile.stats.reputation, 'Sum of this developer’s post scores'],
            ['Posts', profile.stats.postCount, undefined],
            ['Comments', profile.stats.commentCount, undefined],
          ].map(([label, value, title]) => (
            <div key={label as string} title={title as string | undefined}>
              <dt className="text-xs text-ink-subtle">{label}</dt>
              <dd className="text-lg font-semibold tracking-tight text-ink tabular-nums">
                {compactNumber(value as number)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}
