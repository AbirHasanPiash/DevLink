import { cn } from '@/lib/utils/cn';

/**
 * The DevLink mark: two linked nodes, echoing the "link" in the name and the
 * shape of a graph edge between developers.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
      className={cn('size-7', className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="28" height="28" rx="8" fill="url(#devlink-gradient)" />
      <path
        d="M9 10.5 6.2 14 9 17.5"
        stroke="white"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m19 10.5 2.8 3.5-2.8 3.5"
        stroke="white"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 8.2 12 19.8"
        stroke="white"
        strokeOpacity="0.75"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="devlink-gradient" x1="0" y1="0" x2="28" y2="28">
          <stop stopColor="oklch(0.68 0.18 293)" />
          <stop offset="1" stopColor="oklch(0.55 0.22 275)" />
        </linearGradient>
      </defs>
    </svg>
  );
}
