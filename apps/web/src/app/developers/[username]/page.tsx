import type { CursorPageMeta, DeveloperProfile, PostSummary } from '@devlink/contracts';
import { BriefcaseBusiness, FileText, Sparkles } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PostFeed } from '@/components/feed/post-feed';
import { ExperienceList } from '@/components/profile/experience-list';
import { ProfileHeader } from '@/components/profile/profile-header';
import { SkillList } from '@/components/profile/skill-list';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { serverFetch, serverFetchOrNull } from '@/lib/api/server';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username } = await params;
  const profile = await serverFetchOrNull<DeveloperProfile>(
    `/developers/${encodeURIComponent(username)}`,
  );
  if (!profile) return { title: 'Developer not found' };

  return {
    title: profile.data.name,
    description:
      profile.data.headline ??
      `${profile.data.name} on DevLink — ${profile.data.stats.postCount} posts.`,
  };
}

export default async function DeveloperProfilePage({ params }: Params) {
  const { username } = await params;
  const profile = await serverFetchOrNull<DeveloperProfile>(
    `/developers/${encodeURIComponent(username)}`,
  );
  if (!profile) notFound();

  const posts = await serverFetch<PostSummary[], { pagination: CursorPageMeta }>(
    `/developers/${encodeURIComponent(username)}/posts`,
    { query: { limit: 10, sort: 'new' } },
  );

  const { data } = profile;

  return (
    <div className="container-page max-w-5xl space-y-6 pt-6">
      <ProfileHeader profile={data} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 min-w-0 lg:order-1">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold tracking-tight text-ink">
            <FileText className="size-4 text-ink-subtle" />
            Posts
          </h2>

          <div className="overflow-hidden rounded-xl border border-hairline bg-surface">
            <PostFeed
              query={{ author: data.username, sort: 'new', limit: 10 }}
              initialData={{ items: posts.data, pagination: posts.meta.pagination }}
              emptyTitle={data.isSelf ? 'You have not published yet' : 'Nothing published yet'}
              emptyDescription={
                data.isSelf
                  ? 'Your first post is the one that makes this profile worth visiting.'
                  : `${data.name} has not written a post here yet.`
              }
              emptyAction={
                data.isSelf ? (
                  <Button size="sm" asChild>
                    <Link href="/posts/new">Write your first post</Link>
                  </Button>
                ) : (
                  <span />
                )
              }
            />
          </div>
        </div>

        <aside className="order-1 space-y-6 lg:order-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-ink-subtle" />
                Skills
              </CardTitle>
            </CardHeader>
            <CardBody className="pt-1">
              {data.skills.length > 0 ? (
                <SkillList skills={data.skills} />
              ) : (
                <p className="py-2 text-sm text-ink-subtle">
                  {data.isSelf ? (
                    <>
                      You have not added any skills.{' '}
                      <Link href="/settings" className="font-medium text-accent hover:underline">
                        Add some
                      </Link>
                      .
                    </>
                  ) : (
                    'No skills listed yet.'
                  )}
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <BriefcaseBusiness className="size-3.5 text-ink-subtle" />
                Experience
              </CardTitle>
            </CardHeader>
            <CardBody className="pt-2">
              {data.experiences.length > 0 ? (
                <ExperienceList experiences={data.experiences} />
              ) : (
                <p className="text-sm text-ink-subtle">
                  {data.isSelf ? (
                    <>
                      No roles yet.{' '}
                      <Link href="/settings" className="font-medium text-accent hover:underline">
                        Add your work history
                      </Link>
                      .
                    </>
                  ) : (
                    'No work history listed yet.'
                  )}
                </p>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
