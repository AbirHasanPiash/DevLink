import { Compass } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[60dvh] items-center justify-center">
      <EmptyState
        icon={<Compass />}
        title="That page does not exist"
        description="The post may have been deleted, or the link may have a typo in it."
        action={
          <div className="flex gap-2">
            <Button size="sm" asChild>
              <Link href="/">Back to the feed</Link>
            </Button>
            <Button size="sm" variant="secondary" asChild>
              <Link href="/developers">Browse developers</Link>
            </Button>
          </div>
        }
      />
    </div>
  );
}
