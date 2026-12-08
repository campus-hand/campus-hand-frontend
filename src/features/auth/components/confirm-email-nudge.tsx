'use client';

import { MailCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import { authContent } from '../content/auth-content';
import { EmailNudgeSnooze } from '../models/email-nudge-snooze';
import { ReturnTo } from '../models/return-to';
import { useAccount, useAuthFlow } from './auth-hooks';

const copy = authContent.emailNudge;

/**
 * Asks a signed-in person to confirm their email when they haven't yet (they
 * confirmed their phone by SMS instead). "Confirm email" opens the code screen
 * and comes back here; "Not now" hides it until the next visit.
 */
export function ConfirmEmailNudge({ snooze }: { snooze?: EmailNudgeSnooze }) {
  const account = useAccount();
  const { store } = useAuthFlow();
  const router = useRouter();
  const [later, setLater] = useState(false);
  const snoozeStore = snooze ?? EmailNudgeSnooze.forBrowser();

  if (!account?.needsEmailConfirmation || later || snoozeStore.isSnoozed(account.email)) {
    return null;
  }
  const email = account.email;

  function confirm() {
    store?.start({ email, channel: 'email', reason: 'confirm' });
    const here = `${window.location.pathname}${window.location.search}`;
    router.push(ReturnTo.append(SiteRoutes.verifyEmail, here));
  }

  function notNow() {
    snoozeStore.snooze(email);
    setLater(true);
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
          </div>
        </div>
        <div className="flex flex-wrap gap-3 sm:shrink-0">
          <button type="button" className="btn btn-sun" onClick={confirm}>
            {copy.confirm}
          </button>
          <button type="button" className="btn btn-line" onClick={notNow}>
            {copy.later}
          </button>
        </div>
      </div>
    </section>
  );
}
