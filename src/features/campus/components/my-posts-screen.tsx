'use client';

import { PencilLine } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccount } from '@/features/auth/components/account-context';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { MY_POSTS_PROBLEMS, STATUS_HINTS, STATUS_LABELS } from '../content/my-posts-copy';
import { type MyPost, reasonLabel } from '../models/my-post';
import { PostAppealBlock } from './post-appeal';
import {
  createMyPostsSource,
  type MyPostsProblem,
  type MyPostsSource,
} from '../models/my-posts-source';

type View =
  | { state: 'loading' }
  | { state: 'ready'; posts: MyPost[] }
  | { state: 'failed'; problem: MyPostsProblem };

/** The student's own posts: where each one stands and what a moderator said. */
export function MyPostsScreen({ source }: { source?: MyPostsSource }) {
  const account = useAccount();
  const [posts] = useState<MyPostsSource>(() => source ?? createMyPostsSource());
  const [view, setView] = useState<View>({ state: 'loading' });
  const [problem, setProblem] = useState<MyPostsProblem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    if (!account) return;
    let active = true;
    void posts.list().then((result) => {
      if (!active) return;
      setView(
        result.ok
          ? { state: 'ready', posts: result.value }
          : { state: 'failed', problem: result.problem },
      );
    });
    return () => {
      active = false;
    };
  }, [account, posts]);

  if (account === undefined) return <p className="text-ink-2">Loading…</p>;

  if (account === null) {
    return (
      <div className="panel flex flex-col items-start gap-4 p-6">
        <p className="text-lg">Sign in to see your posts.</p>
        <Link
          href={`${SiteRoutes.login}?${ReturnTo.PARAM}=${encodeURIComponent(SiteRoutes.myPosts)}`}
          className="btn btn-sun"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (view.state === 'loading') return <p className="text-ink-2">Loading your posts…</p>;

  if (view.state === 'failed') {
    return (
      <p role="alert" className="notice notice-error">
        {MY_POSTS_PROBLEMS[view.problem]}
      </p>
    );
  }

  const replace = (next: MyPost) =>
    setView({
      state: 'ready',
      posts: view.posts.map((p) => (p.id === next.id ? next : p)),
    });

  const appeal = async (post: MyPost, message: string): Promise<MyPostsProblem | null> => {
    const result = await posts.appeal(post.id, message);
    if (!result.ok) return result.problem;
    replace(post.withAppeal({ canAppeal: false, appeal: { status: 'open', note: null } }));
    return null;
  };

  const send = async (post: MyPost) => {
    setBusy(post.id);
    setProblem(null);
    const result = await posts.submit(post.id);
    setBusy(null);
    if (result.ok) replace(result.value.post);
    else setProblem(result.problem);
  };

  const remove = async (post: MyPost) => {
    setBusy(post.id);
    setProblem(null);
    const result = await posts.remove(post.id);
    if (result.ok && !post.canDelete) {
      // Only the unsent changes went; the live post stays, so read it again.
      const fresh = await posts.get(post.id);
      if (fresh.ok) replace(fresh.value.post);
    } else if (result.ok) {
      setView({ state: 'ready', posts: view.posts.filter((p) => p.id !== post.id) });
    }
    setBusy(null);
    setConfirming(null);
    if (!result.ok) setProblem(result.problem);
  };

  return (
    <div className="flex flex-col gap-5">
      {problem ? (
        <p role="alert" className="notice notice-error">
          {MY_POSTS_PROBLEMS[problem]}
        </p>
      ) : null}

      {view.posts.length === 0 ? (
        <div className="panel flex flex-col items-start gap-4 p-6">
          <p className="text-lg">
            You have not written anything yet. Share what you know about fees, hostels, food or your
            course.
          </p>
          <Link href={SiteRoutes.writePost} className="btn btn-sun">
            <PencilLine className="size-5" aria-hidden="true" />
            Write a post
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {view.posts.map((post) => (
            <li key={post.id}>
              <PostRow
                post={post}
                busy={busy === post.id}
                confirming={confirming === post.id}
                onSend={() => void send(post)}
                onAppeal={(message) => appeal(post, message)}
                onAskDelete={() => setConfirming(post.id)}
                onCancelDelete={() => setConfirming(null)}
                onDelete={() => void remove(post)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PostRow({
  post,
  busy,
  confirming,
  onSend,
  onAppeal,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  post: MyPost;
  busy: boolean;
  confirming: boolean;
  onSend: () => void;
  onAppeal: (message: string) => Promise<MyPostsProblem | null>;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const status = STATUS_LABELS[post.status];
  const word = post.moderatorWord;
  const reason = reasonLabel(word?.reason ?? null);
  const title = post.title || 'Untitled post';

  return (
    <article className="panel flex flex-col gap-3 p-5" aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn('tag', status.tone)}>{status.label}</span>
        <span className="tag bg-surface text-ink-2">{post.category}</span>
        {post.hasPendingEdit ? (
          <span className="tag tag-note">
            {post.open?.status === 'in_review' ? 'Changes with a moderator' : 'Unsent changes'}
          </span>
        ) : null}
      </div>
      <h2 className="text-[19px] leading-snug font-bold">
        {post.isLive ? (
          <Link href={SiteRoutes.blogPost(post.slug)} className="underline-link">
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>
      <p className="text-ink-2 text-[15px]">{STATUS_HINTS[post.status]}</p>

      {reason || word?.note ? (
        <div className="notice flex flex-col items-start gap-1">
          <p className="font-bold">
            {post.status === 'live'
              ? 'Your last changes were not accepted'
              : 'What the moderator said'}
          </p>
          {reason ? <p>{reason}</p> : null}
          {word?.note ? <p>“{word.note}”</p> : null}
        </div>
      ) : null}

      <PostAppealBlock appeal={post.appeal} onAppeal={onAppeal} />

      {confirming ? (
        <div className="flex flex-col items-start gap-3" role="group" aria-label="Are you sure?">
          <p className="font-bold">
            {post.canDelete
              ? `Delete “${title}”? This cannot be undone.`
              : 'Throw away your unsent changes? The live post stays as it is.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-sun" disabled={busy} onClick={onDelete}>
              {busy ? 'Working…' : post.canDelete ? 'Yes, delete it' : 'Yes, discard them'}
            </button>
            <button type="button" className="btn btn-line" onClick={onCancelDelete}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {post.canSubmit ? (
            <button type="button" className="btn btn-sun" disabled={busy} onClick={onSend}>
              {busy ? 'Sending…' : 'Send to a moderator'}
            </button>
          ) : null}
          {post.canEdit ? (
            <Link href={SiteRoutes.editPost(post.id)} className="btn btn-line">
              Edit
            </Link>
          ) : null}
          {post.canDelete || post.canDiscardChanges ? (
            <button type="button" className="btn btn-line" disabled={busy} onClick={onAskDelete}>
              {post.canDelete ? 'Delete' : 'Discard changes'}
            </button>
          ) : null}
        </div>
      )}
    </article>
  );
}
