import { avatarGradient, initials } from '@/lib/utils/avatar';
import { cn } from '@/lib/utils/cn';

const sizes = {
  xs: 'size-6 text-[0.625rem]',
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
  xl: 'size-20 text-2xl',
} as const;

interface AvatarProps {
  name: string;
  username: string;
  src?: string | null;
  size?: keyof typeof sizes;
  className?: string;
}

/**
 * Identity without an upload pipeline: a stable gradient derived from the
 * handle, with initials on top. No third-party avatar service, no network
 * request, and every developer is visually distinct at a glance.
 */
export function Avatar({ name, username, src, size = 'md', className }: AvatarProps) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        className={cn('rounded-full object-cover ring-1 ring-hairline', sizes[size], className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex items-center justify-center rounded-full font-semibold tracking-tight text-white ring-1 ring-black/5 select-none',
        sizes[size],
        className,
      )}
      style={{ backgroundImage: avatarGradient(username) }}
    >
      {initials(name)}
    </span>
  );
}
