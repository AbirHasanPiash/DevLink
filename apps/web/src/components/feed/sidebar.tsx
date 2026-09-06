import type { DeveloperListItem, Tag } from '@devlink/contracts';
import { Hash, Trophy } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { compactNumber } from '@/lib/utils/format';

/** Trending topics, derived from real tag counts rather than a hand-kept list. */
export function TrendingTags({ tags }: { tags: Tag[] }) {
  if (tags.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Hash className="size-3.5 text-ink-subtle" />
          Trending topics
        </CardTitle>
      </CardHeader>
      <CardBody className="pt-1">
        <ul className="-mx-1.5 space-y-0.5">
          {tags.map((tag) => (
            <li key={tag.id}>
              <Link
                href={`/tags/${tag.slug}`}
                className="flex items-center justify-between gap-3 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-surface-sunken"
              >
                <span className="truncate text-[0.8125rem] font-medium text-ink">{tag.name}</span>
                <span className="shrink-0 text-xs text-ink-subtle tabular-nums">
                  {compactNumber(tag.postCount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

/** Reputation = the sum of a developer's post scores, so this is earned, not claimed. */
export function TopDevelopers({ developers }: { developers: DeveloperListItem[] }) {
  if (developers.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Trophy className="size-3.5 text-ink-subtle" />
          Top developers
        </CardTitle>
      </CardHeader>
      <CardBody className="pt-1">
        <ul className="-mx-1.5 space-y-0.5">
          {developers.map((developer) => (
            <li key={developer.id}>
              <Link
                href={`/developers/${developer.username}`}
                className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-surface-sunken"
              >
                <Avatar
                  name={developer.name}
                  username={developer.username}
                  src={developer.avatarUrl}
                  size="sm"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8125rem] font-medium text-ink">
                    {developer.name}
                  </span>
                  <span className="block truncate text-xs text-ink-subtle">
                    {compactNumber(developer.stats.reputation)} rep ·{' '}
                    {compactNumber(developer.stats.postCount)} posts
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/developers"
          className="mt-2 block text-center text-xs font-medium text-accent hover:underline"
        >
          Browse all developers
        </Link>
      </CardBody>
    </Card>
  );
}