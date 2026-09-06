'use client';

import type { PostDetail } from '@devlink/contracts';
import { useMutation } from '@tanstack/react-query';
import { MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { endpoints } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/errors';

export function PostActions({ post }: { post: PostDetail }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const remove = useMutation({
    mutationFn: () => endpoints.posts.remove(post.id),
    onSuccess: () => {
      toast.success('Post deleted');
      router.push('/');
      router.refresh();
    },
    onError: (error) => toast.error('Could not delete', { description: errorMessage(error) }),
  });

  const share = async () => {
    const url = `${window.location.origin}/posts/${post.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied to clipboard');
      }
    } catch {
      // The user dismissed the share sheet — not an error worth reporting.
    }
  };

  return (
    <>
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Post actions">
            <MoreHorizontal />
          </Button>
        </DropdownTrigger>
        <DropdownContent>
          <DropdownItem onSelect={() => void share()}>
            <Share2 />
            Share
          </DropdownItem>
          {post.isAuthor && (
            <>
              <DropdownSeparator />
              <DropdownItem asChild>
                <Link href={`/posts/${post.slug}/edit`}>
                  <Pencil />
                  Edit post
                </Link>
              </DropdownItem>
              <DropdownItem
                onSelect={(event) => {
                  event.preventDefault();
                  setConfirmOpen(true);
                }}
                className="text-negative [&_svg]:text-negative"
              >
                <Trash2 />
                Delete post
              </DropdownItem>
            </>
          )}
        </DropdownContent>
      </Dropdown>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          title="Delete this post?"
          description="The post, its comments and every reaction on it will be removed. This cannot be undone."
        >
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary" size="sm">
                Keep it
              </Button>
            </DialogClose>
            <Button
              variant="danger"
              size="sm"
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Delete post
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
