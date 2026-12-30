'use client';

import { ShieldCheck, Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Notice } from '@/features/auth/components/auth-ui';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { PROBLEM_MESSAGES, type TutoringProblem, type TutoringResult } from '../models/tutoring';
import { ratingLabel, type TutorCheck, type TutorProfile } from '../models/tutors';

const CHECK_TONE: Record<TutorCheck['tone'], string> = {
  note: 'bg-note-bg text-note-fg',
  plain: 'bg-sunken text-ink-2',
};

/** "Results slip checked" with a shield icon. */
export function CheckBadge({ check }: { check: TutorCheck }) {
  return (
    <span className={cn('tag h-auto min-h-8 gap-1.5 px-2.5 text-[14.5px]', CHECK_TONE[check.tone])}>
      <ShieldCheck className="size-4" aria-hidden="true" />
      {check.label}
    </span>
  );
}

/** "★ 4.9 from 21 ratings" */
export function RatingBadge({ tutor }: { tutor: Pick<TutorProfile, 'rating'> }) {
  return (
    <span className="tag bg-paper-tag-bg text-ink h-auto min-h-8 gap-1.5 px-2.5 text-[14.5px]">
      <Star className="fill-sun text-paper-tag-fg size-4" aria-hidden="true" />
      {ratingLabel(tutor)}
    </span>
  );
}

export type Loaded<T> =
  { kind: 'loading' } | { kind: 'failed'; problem: TutoringProblem } | { kind: 'ready'; value: T };

/** Loads once per `round` (bump it to load again); stale answers are ignored. */
export function useLoaded<T>(
  load: () => Promise<TutoringResult<T>>,
  round = 0,
): [Loaded<T>, (value: T) => void] {
  const [state, setState] = useState<Loaded<T>>({ kind: 'loading' });
  useEffect(() => {
    let live = true;
    void load().then((result) => {
      if (!live) return;
      setState(
        result.ok
          ? { kind: 'ready', value: result.value }
          : { kind: 'failed', problem: result.problem },
      );
    });
    return () => {
      live = false;
    };
    // `load` is a new function each render; `round` says when to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);
  return [state, (value: T) => setState({ kind: 'ready', value })];
}

/** Why something did not load, with the way forward (sign in, verify) when there is one. */
export function LoadFailed({
  problem,
  onRetry,
}: {
  problem: TutoringProblem;
  onRetry?: () => void;
}) {
  return (
    <Notice tone="error">
      {PROBLEM_MESSAGES[problem]}{' '}
      {problem === 'signed_out' ? (
        <Link href={SiteRoutes.login} className="font-bold underline">
          Sign in
        </Link>
      ) : problem === 'verify_required' ? (
        <Link href={SiteRoutes.verifyStudent} className="font-bold underline">
          Verify now
        </Link>
      ) : onRetry ? (
        <button type="button" className="font-bold underline" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </Notice>
  );
}
