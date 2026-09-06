'use client';

import { LogOut, PenSquare, Settings, User } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { useSession } from '@/lib/auth/session';

export function UserMenu() {
  const { user, isAuthenticated, signOut } = useSession();

  if (!isAuthenticated || !user) {
    return (
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/login">Sign in</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/register">Join</Link>
        </Button>
      </div>
    );
  }

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          className="rounded-full transition-opacity hover:opacity-85"
          aria-label={`Account menu for ${user.name}`}
        >
          <Avatar name={user.name} username={user.username} src={user.avatarUrl} size="sm" />
        </button>
      </DropdownTrigger>

      <DropdownContent className="min-w-56">
        <div className="flex items-center gap-2.5 px-2.5 py-2">
          <Avatar name={user.name} username={user.username} src={user.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-ink-subtle">@{user.username}</p>
          </div>
        </div>
        <DropdownSeparator />

        <DropdownItem asChild>
          <Link href={`/developers/${user.username}`}>
            <User />
            Your profile
          </Link>
        </DropdownItem>
        <DropdownItem asChild>
          <Link href="/posts/new">
            <PenSquare />
            Write a post
          </Link>
        </DropdownItem>
        <DropdownItem asChild>
          <Link href="/settings">
            <Settings />
            Edit profile
          </Link>
        </DropdownItem>

        <DropdownSeparator />
        <DropdownItem
          onSelect={() => {
            void signOut().then(() => toast.success('Signed out'));
          }}
        >
          <LogOut />
          Sign out
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
