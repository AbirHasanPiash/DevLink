import { describe, expect, it, vi } from 'vitest';
import { compactNumber, dateRange, monthYear, pluralize, timeAgo } from './format';

describe('compactNumber', () => {
  it.each([
    [0, '0'],
    [7, '7'],
    [999, '999'],
    [1000, '1k'],
    [1240, '1.2k'],
    [12_400, '12k'],
    [1_500_000, '1.5M'],
    [-42, '-42'],
  ])('%d -> %s', (input, expected) => {
    expect(compactNumber(input)).toBe(expected);
  });
});

describe('pluralize', () => {
  it('keeps the singular for exactly one', () => {
    expect(pluralize(1, 'comment')).toBe('1 comment');
  });

  it('pluralises everything else, including zero', () => {
    expect(pluralize(0, 'comment')).toBe('0 comments');
    expect(pluralize(4200, 'comment')).toBe('4.2k comments');
  });

  it('accepts an irregular plural', () => {
    expect(pluralize(3, 'reply', 'replies')).toBe('3 replies');
  });
});

describe('timeAgo', () => {
  it('produces the compact form a dense feed needs', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-11T12:00:00Z'));

    expect(timeAgo('2026-02-11T11:58:00Z')).toBe('2m ago');
    expect(timeAgo('2026-02-11T09:00:00Z')).toBe('3h ago');
    expect(timeAgo('2026-02-09T12:00:00Z')).toBe('2d ago');
    expect(timeAgo('2025-02-11T12:00:00Z')).toBe('1y ago');

    vi.useRealTimers();
  });
});

describe('monthYear', () => {
  it('formats a plain ISO date without shifting the month', () => {
    // A naive `new Date('2022-03-01')` is UTC midnight, which is the previous
    // day in any negative-offset timezone — and therefore the wrong month.
    expect(monthYear('2022-03-01')).toBe('Mar 2022');
    expect(monthYear('2022-12-31')).toBe('Dec 2022');
  });
});

describe('dateRange', () => {
  it('shows Present and a running duration for a current role', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-11T12:00:00Z'));

    expect(dateRange('2024-02-01', null, true)).toBe('Feb 2024 — Present · 2 yrs');

    vi.useRealTimers();
  });

  it('shows both ends and the span for a finished role', () => {
    expect(dateRange('2019-01-15', '2022-02-28', false)).toBe('Jan 2019 — Feb 2022 · 3 yrs 1 mo');
  });

  it('handles a role shorter than a year', () => {
    expect(dateRange('2023-01-01', '2023-05-01', false)).toBe('Jan 2023 — May 2023 · 4 mos');
  });

  it('omits the duration when start and end are the same month', () => {
    expect(dateRange('2023-01-01', '2023-01-20', false)).toBe('Jan 2023 — Jan 2023');
  });
});
