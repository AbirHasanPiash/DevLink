'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from '@/components/ui/dropdown';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Change theme">
          {/*
            The server cannot know the viewer's theme, so the icon is chosen by
            CSS rather than by state: next-themes sets the `dark` class on <html>
            before first paint, which means no mounted-flag effect and no
            hydration mismatch.
          */}
          <Sun className="dark:hidden" />
          <Moon className="hidden dark:block" />
        </Button>
      </DropdownTrigger>
      <DropdownContent>
        {OPTIONS.map((option) => (
          <DropdownItem
            key={option.value}
            onSelect={() => setTheme(option.value)}
            className={theme === option.value ? 'text-accent' : undefined}
          >
            <option.icon />
            {option.label}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
