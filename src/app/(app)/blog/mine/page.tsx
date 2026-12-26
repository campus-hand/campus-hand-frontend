import { PencilLine } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { MyPostsScreen } from '@/features/campus/components/my-posts-screen';
import { SiteRoutes } from '@/lib/routes';

export const metadata: Metadata = { title: 'My posts' };

export default function MyPostsPage() {
  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6 px-5 pt-6 pb-12 sm:px-8 lg:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-ink-2 text-[13px] font-bold tracking-[.09em] uppercase">Campus</p>
          <h1 className="display text-[clamp(44px,6vw,72px)]">My posts</h1>
        </div>
        <Link href={SiteRoutes.writePost} className="btn btn-sun">
          <PencilLine className="size-5" aria-hidden="true" />
          Write a post
        </Link>
      </header>
      <MyPostsScreen />
    </div>
  );
}
