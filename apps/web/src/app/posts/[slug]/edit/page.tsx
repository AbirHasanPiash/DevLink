import type { PostDetail } from '@devlink/contracts';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PostComposer } from '@/components/post/post-composer';
import { serverFetchOrNull } from '@/lib/api/server';
import { getServerSession } from '@/lib/auth/server-session';

export const metadata: Metadata = { title: 'Edit post' };
export const dynamic = 'force-dynamic';

export default async function EditPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const user = await getServerSession();
  if (!user) redirect(`/login?next=/posts/${slug}/edit`);

  const post = await serverFetchOrNull<PostDetail>(`/posts/${encodeURIComponent(slug)}`);
  if (!post) notFound();
  // The API enforces this too; checking here avoids rendering a form that
  // could only ever fail.
  if (!post.data.isAuthor) redirect(`/posts/${slug}`);

  return (
    <div className="container-page max-w-3xl pt-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink">Edit post</h1>
        <p className="mt-1 text-sm text-ink-muted">
          The URL stays the same, so links people have already shared keep working.
        </p>
      </header>

      <PostComposer post={post.data} />
    </div>
  );
}
