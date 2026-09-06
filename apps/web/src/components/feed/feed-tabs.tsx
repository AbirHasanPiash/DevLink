'use client';

import { POST_SORTS, type PostSort } from '@devlink/contracts';
import { Clock, Flame, MessageSquare, TrendingUp } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Tabs, type TabItem } from '@/components/ui/tabs';

const META: Record<PostSort, { label: string; icon: React.ReactNode }> = {
  hot: { label: 'Hot', icon: <Flame /> },
  top: { label: 'Top', icon: <TrendingUp /> },
  new: { label: 'New', icon: <Clock /> },
  discussed: { label: 'Discussed', icon: <MessageSquare /> },
};

/**
 * Sort selection lives in the URL, so a particular view of the feed is
 * shareable, bookmarkable, and survives a refresh.
 */
export function FeedTabs({ active }: { active: PostSort }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const items: TabItem[] = POST_SORTS.map((sort) => {
    const params = new URLSearchParams(searchParams.toString());
    if (sort === 'hot') params.delete('sort');
    else params.set('sort', sort);

    const queryString = params.toString();
    return {
      value: sort,
      label: META[sort].label,
      icon: META[sort].icon,
      href: queryString ? `${pathname}?${queryString}` : pathname,
    };
  });

  return <Tabs items={items} active={active} />;
}
