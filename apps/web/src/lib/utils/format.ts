import { formatDistanceToNowStrict, format, parseISO } from 'date-fns';

/** "3h ago", "2d ago" — compact enough for a dense feed. */
export function timeAgo(iso: string): string {
  const distance = formatDistanceToNowStrict(parseISO(iso), { addSuffix: false });
  return `${distance
    .replace(' seconds', 's')
    .replace(' second', 's')
    .replace(' minutes', 'm')
    .replace(' minute', 'm')
    .replace(' hours', 'h')
    .replace(' hour', 'h')
    .replace(' days', 'd')
    .replace(' day', 'd')
    .replace(' months', 'mo')
    .replace(' month', 'mo')
    .replace(' years', 'y')
    .replace(' year', 'y')
    .replace(/\s/g, '')} ago`;
}

export function fullDate(iso: string): string {
  return format(parseISO(iso), 'd MMMM yyyy');
}

/** "Mar 2022" — used on the profile timeline. */
export function monthYear(isoDate: string): string {
  return format(parseISO(isoDate), 'MMM yyyy');
}

/** "Mar 2022 — Present · 2 yrs 4 mos" */
export function dateRange(start: string, end: string | null, isCurrent: boolean): string {
  const from = monthYear(start);
  const to = isCurrent ? 'Present' : end ? monthYear(end) : 'Present';

  const startDate = parseISO(start);
  const endDate = end && !isCurrent ? parseISO(end) : new Date();
  const months =
    (endDate.getFullYear() - startDate.getFullYear()) * 12 +
    (endDate.getMonth() - startDate.getMonth());

  const years = Math.floor(months / 12);
  const remainder = months % 12;
  const parts = [
    years > 0 ? `${years} yr${years === 1 ? '' : 's'}` : null,
    remainder > 0 ? `${remainder} mo${remainder === 1 ? '' : 's'}` : null,
  ].filter(Boolean);

  return `${from} — ${to}${parts.length > 0 ? ` · ${parts.join(' ')}` : ''}`;
}

/** 1 → "1", 1200 → "1.2k", 1_500_000 → "1.5M" */
export function compactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs < 1000) return String(value);
  if (abs < 1_000_000) {
    const scaled = value / 1000;
    return `${Number(scaled.toFixed(scaled < 10 ? 1 : 0))}k`;
  }
  const scaled = value / 1_000_000;
  return `${Number(scaled.toFixed(scaled < 10 ? 1 : 0))}M`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${compactNumber(count)} ${count === 1 ? singular : plural}`;
}
