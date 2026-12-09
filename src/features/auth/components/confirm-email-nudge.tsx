'use client';

import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { emailNudgeContent } from '../content/email-nudge-content';
import { EmailNudgeSnooze } from '../models/email-nudge-snooze';
import { ReturnTo } from '../models/return-to';
import { useAccount, useAuthFlow } from './account-context';

const copy = emailNudgeContent;

/** This page (path and query), for coming back after confirming or changing the email. */
function here(): string {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * Asks a signed-in person to confirm their email when they haven't yet (they
 * confirmed their phone by SMS instead). "Confirm email" opens the code screen
 * and comes back here; "Change it" fixes a typo first; "Not now" hides it until
 * the next visit.
 *
 * `panel` sits at the top of app pages; `slim` is a one-line banner for
 * full-screen pages like the reader, so it doesn't cover the note.
 */
export function ConfirmEmailNudge({
  variant = 'panel',
  snooze,
}: {
  variant?: 'panel' | 'slim';
  snooze?: EmailNudgeSnooze;
}) {
  const account = useAccount();
  const [later, setLater] = useState(false);
  const snoozeStore = snooze ?? EmailNudgeSnooze.forBrowser();

  if (!account?.needsEmailConfirmation || later || snoozeStore.isSnoozed(account.email)) {
    return null;
  }
  return (
    <NudgeView
      email={account.email}
      slim={variant === 'slim'}
      onLater={() => {
        snoozeStore.snooze(account.email);
        setLater(true);
      }}
    />
  );
}

/** Rendered only when there is something to ask, so pages without a session never need the router. */
function NudgeView({
  email,
  slim,
  onLater,
}: {
  email: string;
  slim: boolean;
  onLater: () => void;
}) {
  const { store } = useAuthFlow();
  const router = useRouter();

  function confirm() {
    store?.start({ email, channel: 'email', reason: 'confirm' });
    router.push(ReturnTo.append(SiteRoutes.verifyEmail, here()));
  }

  // Built on click, so the link carries the page it was clicked on.
  function changeHref(): string {
    return ReturnTo.append(SiteRoutes.changeEmail, here());
  }

  const changeLink = (
    <span className={cn('text-ink-2', slim ? 'text-[14.5px]' : 'text-[15px]')}>
      {copy.wrongEmail}{' '}
      <Link
        href={SiteRoutes.changeEmail}
        onClick={(event) => {
          event.preventDefault();
          router.push(changeHref());
        }}
        className="text-link inline-flex min-h-11 items-center font-bold underline underline-offset-2"
      >
        {copy.changeIt}
      </Link>
    </span>
  );

  if (slim) {
    return (
      <section
        aria-labelledby="confirm-email-title"
        className="border-rule bg-sunken flex flex-wrap items-center gap-x-4 gap-y-1 border-b-2 px-4 py-1.5 sm:px-6"
      >
        <MailCheck className="size-5 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[15px] leading-snug">
          <strong id="confirm-email-title">{copy.title}</strong>{' '}
          <span className="text-ink-2">
            <b className="text-ink break-all">{email}</b>
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-x-3">
          <button type="button" className="btn btn-sun min-h-11 px-4 text-[15px]" onClick={confirm}>
            {copy.confirm}
          </button>
          <button
            type="button"
            className="text-ink-2 min-h-11 px-2 text-[15px] font-semibold underline underline-offset-2"
            onClick={onLater}
          >
            {copy.later}
          </button>
          {changeLink}
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="confirm-email-title" className="px-5 pt-4 sm:px-8 lg:px-10 lg:pt-6">
      <div className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span className="bg-sun text-on-sun grid size-11 shrink-0 place-items-center rounded-[12px] shadow-[inset_0_0_0_2px_var(--edge)]">
            <MailCheck className="size-[22px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="confirm-email-title" className="text-[18px] leading-snug font-bold">
              {copy.title}
            </h2>
            <p className="text-ink-2 mt-1 text-[15.5px] leading-normal">
              {copy.textBefore} <b className="text-ink break-all">{email}</b>
              {copy.textAfter}
            </p>
            {changeLink}
          </div>
        </div>
        <div className="flex flex-wrap gap-3 sm:shrink-0">
          <button type="button" className="btn btn-sun" onClick={confirm}>
            {copy.confirm}
          </button>
          <button type="button" className="btn btn-line" onClick={onLater}>
            {copy.later}
          </button>
        </div>
      </div>
    </section>
  );
}
