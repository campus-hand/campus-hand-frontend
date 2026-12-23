'use client';

import {
  ArrowDown,
  ArrowUp,
  Heading2,
  Lightbulb,
  ListOrdered,
  Pilcrow,
  Plus,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { useAccount } from '@/features/auth/components/account-context';
import { ReturnTo } from '@/features/auth/models/return-to';
import { FieldError, SelectField } from '@/features/upload/components/form-bits';
import { SiteRoutes } from '@/lib/routes';
import { MY_POSTS_PROBLEMS } from '../content/my-posts-copy';
import { CAMPUS_CATEGORIES, type CampusCategory, type PostBlock } from '../models/campus-post';
import { type BlockKind, type DraftField, POST_LIMITS, PostDraft } from '../models/my-post';
import {
  createMyPostsSource,
  type MyPostsProblem,
  type MyPostsSource,
} from '../models/my-posts-source';

const BLOCK_NAMES: Record<BlockKind, string> = {
  p: 'Paragraph',
  h: 'Heading',
  steps: 'Steps',
  tip: 'Tip',
};

const BLOCK_ICONS = { p: Pilcrow, h: Heading2, steps: ListOrdered, tip: Lightbulb } as const;

const BLOCK_MAX: Record<Exclude<BlockKind, 'steps'>, number> = {
  p: POST_LIMITS.paragraphMax,
  h: POST_LIMITS.headingMax,
  tip: POST_LIMITS.tipMax,
};

type Load =
  { state: 'loading' } | { state: 'ready' } | { state: 'failed'; problem: MyPostsProblem };

/**
 * Write a campus post, or edit one of your own (?post=id). Save keeps it as a
 * draft; "Send to a moderator" saves it and puts it in the review queue.
 */
export function PostEditor({
  institutionSlug,
  postId,
  source,
}: {
  institutionSlug: string;
  postId?: string;
  source?: MyPostsSource;
}) {
  const account = useAccount();
  const router = useRouter();
  const [posts] = useState<MyPostsSource>(() => source ?? createMyPostsSource());
  const [draft, setDraft] = useState(() => PostDraft.empty());
  const [load, setLoad] = useState<Load>(() =>
    postId ? { state: 'loading' } : { state: 'ready' },
  );
  const [shown, setShown] = useState<Partial<Record<DraftField, string>>>({});
  const [problem, setProblem] = useState<MyPostsProblem | null>(null);
  const [saving, setSaving] = useState<'draft' | 'send' | null>(null);
  const [isLive, setIsLive] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!postId || !account) return;
    let active = true;
    void posts.get(postId).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setLoad({ state: 'failed', problem: result.problem });
        return;
      }
      const { post, content } = result.value;
      if (!post.canEdit) {
        setLoad({ state: 'failed', problem: post.status === 'in_review' ? 'in_review' : 'closed' });
        return;
      }
      setDraft(
        new PostDraft(
          content.body.length ? content : { ...content, body: [{ kind: 'p', text: '' }] },
        ),
      );
      setIsLive(post.isLive);
      setLoad({ state: 'ready' });
    });
    return () => {
      active = false;
    };
  }, [account, postId, posts]);

  if (account === undefined) return <p className="text-ink-2">Loading…</p>;

  if (account === null) {
    const back = postId ? SiteRoutes.editPost(postId) : SiteRoutes.writePost;
    return (
      <div className="panel flex flex-col items-start gap-4 p-6">
        <p className="text-lg">Sign in to write for Campus.</p>
        <Link
          href={`${SiteRoutes.login}?${ReturnTo.PARAM}=${encodeURIComponent(back)}`}
          className="btn btn-sun"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (load.state === 'loading') return <p className="text-ink-2">Opening your post…</p>;

  if (load.state === 'failed') {
    return (
      <div className="flex flex-col items-start gap-4">
        <p role="alert" className="notice notice-error">
          {MY_POSTS_PROBLEMS[load.problem]}
        </p>
        <Link href={SiteRoutes.myPosts} className="btn btn-line">
          Back to my posts
        </Link>
      </div>
    );
  }

  const save = async (submit: boolean) => {
    const found = draft.problems();
    setShown(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setSaving(submit ? 'send' : 'draft');
    const content = draft.sendable;
    const result = postId
      ? await posts.update(postId, content, submit)
      : await posts.create(institutionSlug, content, submit);
    setSaving(null);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    router.push(SiteRoutes.myPosts);
  };

  const change = (next: PostDraft) => {
    setDraft(next);
    if (Object.keys(shown).length) setShown(next.problems());
  };

  const { content } = draft;

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save(true);
      }}
    >
      {isLive ? (
        <p className="notice">
          Your post stays as it is on Campus while a moderator checks these changes.
        </p>
      ) : null}

      <SelectField
        id={`${id}-category`}
        label="Topic"
        value={content.category}
        onChange={(value) =>
          change(draft.with({ category: (value || CAMPUS_CATEGORIES[0]) as CampusCategory }))
        }
        options={CAMPUS_CATEGORIES.map((c) => ({ value: c, label: c }))}
        placeholder="Choose a topic"
      />

      <TextField
        id={`${id}-title`}
        label="Title"
        value={content.title}
        max={POST_LIMITS.titleMax}
        error={shown.title}
        hint="Say what a student will learn, like “Paying for a retake, step by step”."
        onChange={(title) => change(draft.with({ title }))}
      />

      <TextField
        id={`${id}-summary`}
        label="Summary"
        value={content.summary}
        max={POST_LIMITS.summaryMax}
        error={shown.summary}
        hint="One or two sentences. It shows on the Campus list."
        area
        onChange={(summary) => change(draft.with({ summary }))}
      />

      <fieldset
        className="flex flex-col gap-4"
        aria-describedby={shown.body ? `${id}-body-error` : undefined}
      >
        <legend className="mb-2 text-[16px] font-bold">Your post</legend>
        {content.body.map((block, index) => (
          <BlockEditor
            // Blocks have no ids of their own; the index is their place in the post.
            key={index}
            id={`${id}-block-${index}`}
            block={block}
            index={index}
            count={content.body.length}
            onChange={(next) => change(draft.replaceBlock(index, next))}
            onMove={(by) => change(draft.moveBlock(index, by))}
            onRemove={() => change(draft.removeBlock(index))}
          />
        ))}
        {shown.body ? <FieldError id={`${id}-body-error`}>{shown.body}</FieldError> : null}
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Add to your post">
          {(Object.keys(BLOCK_NAMES) as BlockKind[]).map((kind) => {
            const Icon = BLOCK_ICONS[kind];
            return (
              <button
                key={kind}
                type="button"
                className="btn btn-line"
                disabled={content.body.length >= POST_LIMITS.blocksMax}
                onClick={() => change(draft.addBlock(kind))}
              >
                <Plus className="size-4" aria-hidden="true" />
                <Icon className="size-4" aria-hidden="true" />
                {BLOCK_NAMES[kind]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <p className="text-ink-2 text-[15px]">
        A moderator checks every post against the campus blog rules before other students see it.
        Leave out phone numbers, names of private people and anything you would not say in class.
      </p>

      {problem ? (
        <p role="alert" className="notice notice-error">
          {MY_POSTS_PROBLEMS[problem]}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-sun" disabled={saving !== null}>
          {saving === 'send' ? 'Sending…' : 'Send to a moderator'}
        </button>
        <button
          type="button"
          className="btn btn-line"
          disabled={saving !== null}
          onClick={() => void save(false)}
        >
          {saving === 'draft' ? 'Saving…' : 'Save draft'}
        </button>
        <Link href={SiteRoutes.myPosts} className="btn btn-line">
          My posts
        </Link>
      </div>
    </form>
  );
}

function TextField({
  id,
  label,
  value,
  max,
  error,
  hint,
  area,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  max: number;
  error?: string;
  hint?: string;
  area?: boolean;
  onChange: (value: string) => void;
}) {
  const describedBy = [error ? `${id}-error` : '', hint ? `${id}-hint` : '']
    .filter(Boolean)
    .join(' ');
  const props = {
    id,
    value,
    maxLength: max,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  } as const;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[16px] font-bold">
          {label}
        </label>
        <span className="text-ink-2 text-[13px]" aria-hidden="true">
          {value.length}/{max}
        </span>
      </div>
      <div className={area ? 'field field-area' : 'field'} data-invalid={error ? '' : undefined}>
        {area ? (
          <textarea {...props} rows={3} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input {...props} type="text" onChange={(e) => onChange(e.target.value)} />
        )}
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-2 text-[14.5px]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** One part of the post, with buttons to move it or take it out. */
function BlockEditor({
  id,
  block,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  id: string;
  block: PostBlock;
  index: number;
  count: number;
  onChange: (block: PostBlock) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const name = `${BLOCK_NAMES[block.kind]} ${index + 1}`;
  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={block.kind === 'steps' ? `${id}-0` : id} className="font-bold">
          {name}
        </label>
        <div className="flex gap-1">
          <IconButton label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp className="size-5" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={`Move ${name} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="size-5" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Remove ${name}`} disabled={count === 1} onClick={onRemove}>
            <Trash2 className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      {block.kind === 'steps' ? (
        <StepsEditor
          id={id}
          name={name}
          items={block.items}
          onChange={(items) => onChange({ kind: 'steps', items })}
        />
      ) : (
        <div className={block.kind === 'h' ? 'field' : 'field field-area'}>
          {block.kind === 'h' ? (
            <input
              id={id}
              type="text"
              value={block.text}
              maxLength={BLOCK_MAX.h}
              onChange={(e) => onChange({ kind: 'h', text: e.target.value })}
            />
          ) : (
            <textarea
              id={id}
              value={block.text}
              rows={block.kind === 'p' ? 5 : 3}
              maxLength={BLOCK_MAX[block.kind]}
              onChange={(e) => onChange({ kind: block.kind, text: e.target.value })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function StepsEditor({
  id,
  name,
  items,
  onChange,
}: {
  id: string;
  name: string;
  items: readonly string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((item, i) => (
        // Steps have no ids; the index is the step number.
        <li key={i} className="flex items-center gap-2">
          <span className="display w-6 flex-none text-xl" aria-hidden="true">
            {i + 1}
          </span>
          <div className="field flex-1">
            <input
              id={`${id}-${i}`}
              type="text"
              aria-label={`${name}, step ${i + 1}`}
              value={item}
              maxLength={POST_LIMITS.stepMax}
              onChange={(e) => onChange(items.map((v, j) => (j === i ? e.target.value : v)))}
            />
          </div>
          <IconButton
            label={`Remove step ${i + 1}`}
            disabled={items.length === 1}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            <Trash2 className="size-5" aria-hidden="true" />
          </IconButton>
        </li>
      ))}
      <li>
        <button
          type="button"
          className="btn btn-line"
          disabled={items.length >= POST_LIMITS.stepsMax}
          onClick={() => onChange([...items, ''])}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add a step
        </button>
      </li>
    </ol>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="hover:bg-sunken grid size-11 place-items-center rounded-xl disabled:opacity-40"
    >
      {children}
    </button>
  );
}
