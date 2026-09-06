import type { DeveloperProfile } from '@devlink/contracts';
import { BriefcaseBusiness, Sparkles, User } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ExperiencesEditor } from '@/components/profile/experiences-editor';
import { ProfileForm } from '@/components/profile/profile-form';
import { ProfileStrength } from '@/components/profile/profile-strength';
import { SkillsEditor } from '@/components/profile/skills-editor';
import { serverFetch } from '@/lib/api/server';
import { getServerSession } from '@/lib/auth/server-session';

export const metadata: Metadata = {
  title: 'Edit your profile',
  description: 'Update your headline, skills and work history.',
};

export const dynamic = 'force-dynamic';

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'skills', label: 'Skills', icon: Sparkles },
  { id: 'experience', label: 'Experience', icon: BriefcaseBusiness },
];

export default async function SettingsPage() {
  const user = await getServerSession();
  if (!user) redirect('/login?next=/settings');

  const profile = await serverFetch<DeveloperProfile>('/developers/me');

  return (
    <div className="container-page max-w-5xl pt-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Your profile</h1>
          <p className="mt-1 text-sm text-ink-muted">
            This is what other developers see at{' '}
            <Link
              href={`/developers/${profile.data.username}`}
              className="font-medium text-accent hover:underline"
            >
              /developers/{profile.data.username}
            </Link>
          </p>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-10">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <section key={id} id={id} className="scroll-mt-20">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold tracking-tight text-ink">
                <Icon className="size-4 text-ink-subtle" />
                {label}
              </h2>

              {id === 'profile' && <ProfileForm profile={profile.data} />}
              {id === 'skills' && <SkillsEditor initialSkills={profile.data.skills} />}
              {id === 'experience' && (
                <ExperiencesEditor initialExperiences={profile.data.experiences} />
              )}
            </section>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <ProfileStrength profile={profile.data} />

          <nav aria-label="Sections" className="rounded-xl border border-hairline bg-surface p-2">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
              >
                <Icon className="size-4 text-ink-subtle" />
                {label}
              </a>
            ))}
          </nav>
        </aside>
      </div>
    </div>
  );
}
