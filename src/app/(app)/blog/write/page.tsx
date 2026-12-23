import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { PostEditor } from '@/features/campus/components/post-editor';
import { getViewer } from '@/features/student-app/data';

export const metadata: Metadata = { title: 'Write a post' };

async function Editor({ postId }: { postId?: string }) {
  const viewer = await getViewer();
  return <PostEditor institutionSlug={viewer.studyPlace.institutionSlug} postId={postId} />;
}

/** A new campus post, or ?post=<id> to edit one of your own. */
export default function WritePostPage({ searchParams }: PageProps<'/blog/write'>) {
  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6 px-5 pt-6 pb-12 sm:px-8 lg:pt-10">
      <header>
        <p className="text-ink-2 text-[13px] font-bold tracking-[.09em] uppercase">Campus</p>
        <h1 className="display text-[clamp(44px,6vw,72px)]">Write a post</h1>
        <p className="text-ink-2 mt-1 text-[17px]">
          Fees, hostels, food, courses: share what you know. A moderator checks it first.
        </p>
      </header>
      <Suspense fallback={<ScreenLoading label="Opening the editor" />}>
        {searchParams.then(({ post }) => (
          <Editor postId={typeof post === 'string' && post ? post.slice(0, 64) : undefined} />
        ))}
      </Suspense>
    </div>
  );
}
