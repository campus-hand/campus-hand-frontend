'use client';

import { Flag } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { useAccount } from '@/features/auth/components/account-context';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import {
  createPostReportSource,
  REPORT_NOTE_MAX,
  REPORT_REASONS,
  reportProblem,
  type PostReportSource,
  type ReportProblem,
  type ReportReason,
} from '../models/post-report';

const PROBLEMS: Record<ReportProblem, string> = {
  signed_out: 'Sign in again to report this post.',
  not_found: 'This post is no longer on the blog.',
  too_many: 'You have sent a lot of reports. Try again in a minute.',
  needs_note: 'Say what is wrong in a few words.',
  network: 'The report did not send. Check your connection and try again.',
};

const linkClass = 'text-link flex min-h-11 flex-none items-center gap-1.5 font-bold underline';

/**
 * "Report a problem" under a post. Signed-in readers pick a blog rule and can
 * add a note; signed-out readers are asked to sign in first.
 */
export function ReportPost({ slug, source }: { slug: string; source?: PostReportSource }) {
  const account = useAccount();
  const [reports] = useState<PostReportSource>(() => source ?? createPostReportSource());
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<ReportProblem | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const id = useId();

  if (account === undefined) return null;

  if (account === null) {
    const back = `${SiteRoutes.login}?${ReturnTo.PARAM}=${encodeURIComponent(SiteRoutes.blogPost(slug))}`;
    return (
      <Link href={back} className={linkClass}>
        <Flag className="size-4" aria-hidden="true" />
        Sign in to report
      </Link>
    );
  }

  if (sent) {
    return (
      <p role="status" className="font-bold">
        Thanks. A moderator will look at it.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        className={linkClass}
        aria-expanded={false}
        onClick={() => setOpen(true)}
      >
        <Flag className="size-4" aria-hidden="true" />
        Report a problem
      </button>
    );
  }

  const send = async () => {
    if (!reason) {
      setProblem(null);
      return;
    }
    const local = reportProblem(reason, note);
    if (local) {
      setProblem(local);
      return;
    }
    setSending(true);
    const result = await reports.report(slug, reason, note);
    setSending(false);
    if (result.ok) setSent(true);
    else setProblem(result.problem);
  };

  return (
    <form
      className="flex w-full flex-col gap-3"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend id={`${id}-title`} className="mb-1 font-bold">
          What is wrong with this post?
        </legend>
        {REPORT_REASONS.map((r) => (
          <label key={r.key} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name={`${id}-reason`}
              value={r.key}
              checked={reason === r.key}
              onChange={() => {
                setReason(r.key);
                setProblem(null);
              }}
              className="size-5 accent-[var(--cobalt)]"
            />
            {r.label}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-note`} className="font-bold">
        {reason === 'other' ? 'Say what is wrong' : 'Anything to add (optional)'}
      </label>
      <div className="field field-area" data-invalid={problem === 'needs_note' ? '' : undefined}>
        <textarea
          id={`${id}-note`}
          value={note}
          maxLength={REPORT_NOTE_MAX}
          rows={3}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <p className="text-ink-2 text-[14px]">
        The writer never sees who reported it. A moderator checks it against the blog rules.
      </p>
      {problem ? (
        <p role="alert" className="notice notice-error">
          {PROBLEMS[problem]}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-sun" disabled={!reason || sending}>
          {sending ? 'Sending…' : 'Send report'}
        </button>
        <button
          type="button"
          className="btn btn-line"
          onClick={() => {
            setOpen(false);
            setProblem(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
