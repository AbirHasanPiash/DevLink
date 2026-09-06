import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostComposer } from '@/components/post/post-composer';
import { getServerSession } from '@/lib/auth/server-session';

export const metadata: Metadata = {
  title: 'Write a post',
  description: 'Publish something to the DevLink community.',
};

export default async function NewPostPage() {
  // Guard on the server: an unauthenticated visitor never even downloads the
  // composer, and there is no flash of a form they cannot submit.
  const user = await getServerSession();
  if (!user) redirect('/login?next=/posts/new');

  return (
    <div className="container-page max-w-3xl pt-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink">Write a post</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Posts are markdown. The feed ranks on discussion as much as votes, so write something
          worth arguing about.
        </p>
      </header>

      <PostComposer />
    </div>
  );
}
