import type { DeveloperListItem, OffsetPageMeta } from '@devlink/contracts';
import type { Metadata } from 'next';
import { DeveloperDirectory } from '@/components/profile/developer-directory';
import { serverFetch } from '@/lib/api/server';

export const metadata: Metadata = {
  title: 'Developers',
  description: 'Browse the developers on DevLink by skill, activity and availability.',
};

export const dynamic = 'force-dynamic';

export default async function DevelopersPage() {
  const directory = await serverFetch<DeveloperListItem[], { pagination: OffsetPageMeta }>(
    '/developers',
    { query: { limit: 12, sort: 'reputation' } },
  );

  return (
    <div className="container-page pt-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink">Developers</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Ranked by reputation — the sum of the scores of everything they have published here.
        </p>
      </header>

      <DeveloperDirectory
        initialData={{ items: directory.data, pagination: directory.meta.pagination }}
      />
    </div>
  );
}
