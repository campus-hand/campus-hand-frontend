'use client';

import { BadgeCheck } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useSyncExternalStore } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import {
  needsStudentId,
  type VerificationStatus,
  verifyProblemMessage,
} from '../models/verification';

const noSubscribe = () => () => {};

/** ?returnTo=, read after hydration. */
export function useNext(): string {
  const search = useSyncExternalStore(
    noSubscribe,
    () => window.location.search,
    () => '',
  );
  return ReturnTo.fromSearch(search);
}

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "3 Feb 2027" */
export const dayLabel = (date: Date): string => DAY.format(date);

export function Shell({ children }: { children: ReactNode }) {
  return (
    <main id="app-main" className="mx-auto flex max-w-[560px] flex-col gap-6 px-5 pt-10 pb-12">
      {children}
    </main>
  );
}

export function Eyebrow() {
  return <p className="text-mute text-[14px] font-bold">Verify you are a student</p>;
}

export function ModeratorNote() {
  return (
    <p className="text-mute text-[14.5px]">
      A moderator checks it, usually within a day. You can keep browsing meanwhile.
    </p>
  );
}

export function LoadingView() {
  return (
    <Shell>
      <p role="status" className="text-ink-2 text-[15.5px]">
        Opening…
      </p>
    </Shell>
  );
}

/** Log in, then come back to `here` (which keeps its own returnTo). */
export function SignedOutView({ here }: { here: string }) {
  return (
    <Shell>
      <h1 className="display text-[clamp(40px,10vw,56px)]">Log in to verify</h1>
      <Link href={ReturnTo.append(SiteRoutes.login, here)} className="btn btn-sun w-full">
        Log in
      </Link>
    </Shell>
  );
}

export function LoadErrorView({ onRetry }: { onRetry: () => void }) {
  return (
    <Shell>
      <div role="alert" className="panel flex flex-col items-start gap-3 p-5">
        <p className="text-[15.5px]">{verifyProblemMessage({ ok: false, problem: 'network' })}</p>
        <button type="button" className="btn btn-line" onClick={onRetry}>
          Try again
        </button>
      </div>
    </Shell>
  );
}

export function PickPlaceView({ here }: { here: string }) {
  return (
    <Shell>
      <Eyebrow />
      <h1 className="display text-[38px]">Pick your course first</h1>
      <p className="text-ink-2 text-[16px]">
        Tell us your university and programme, then verify that you study there.
      </p>
      <Link href={ReturnTo.append(SiteRoutes.place, here)} className="btn btn-sun w-full">
        Pick your course
      </Link>
    </Shell>
  );
}

/** Verified. An admission letter lapses, so it says until when and offers the student ID. */
export function VerifiedView({
  status,
  next,
  studentIdHref,
}: {
  status: VerificationStatus;
  next: string;
  /** Where to add a student ID, when an admission letter verified them. */
  studentIdHref?: string;
}) {
  const verified = status.verified;
  if (!verified) return null;
  const lapses = needsStudentId(status) && verified.expiresAt ? verified.expiresAt : null;
  return (
    <Shell>
      <span className="bg-forest text-on-forest grid size-14 place-items-center rounded-[16px] shadow-[inset_0_0_0_2px_var(--edge),3px_3px_0_var(--drop)]">
        <BadgeCheck className="size-7" aria-hidden="true" />
      </span>
      {/* TODO(content): verified screen copy. */}
      <h1 className="display text-[clamp(40px,10vw,56px)]">You are verified</h1>
      <p className="text-ink-2 text-[16px]">
        {status.institution
          ? `Campus Hand knows you study at ${status.institution.name}.`
          : 'Campus Hand knows you are a student.'}
        {verified.email ? ` Verified with ${verified.email}.` : ''}
      </p>
      {lapses ? (
        <div className="notice">
          <BadgeCheck className="size-5" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p>
              Your admission letter verifies you until <b>{dayLabel(lapses)}</b>. Add your student
              ID before then to stay verified.
            </p>
            {studentIdHref ? (
              <Link
                href={studentIdHref}
                className="text-link inline-flex min-h-11 items-center font-bold"
              >
                Add my student ID
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      <Link href={next} className="btn btn-sun w-full">
        Continue
      </Link>
    </Shell>
  );
}
