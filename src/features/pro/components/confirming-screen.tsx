'use client';

import { CircleAlert, CircleCheck, LoaderCircle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { checkoutContent } from '../content/checkout';
import {
  type CheckoutSource,
  ConfirmingOutcome,
  type ConfirmingView,
  type PaymentLookup,
} from '../models/checkout';
import { shortDate } from '../models/plan';
import { defaultCheckoutSource } from './checkout-hooks';
import { NotLiveNote } from './pay-bits';
import { planCatalog } from './plan-catalog';

const copy = checkoutContent.confirming;
const outcome = new ConfirmingOutcome(planCatalog);

/**
 * Asks the API about a payment every `pollMs` until it is settled, or until
 * `giveUpMs` has passed ("slow"). `checkAgain` starts another round.
 */
function usePaymentView(
  source: CheckoutSource,
  reference: string,
  pollMs: number,
  giveUpMs: number,
): { view: ConfirmingView; checkAgain: () => void } {
  const [seen, setSeen] = useState<{ lookup: PaymentLookup | null; waitedMs: number }>({
    lookup: null,
    waitedMs: 0,
  });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!reference) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    async function ask() {
      const lookup = await source.payment(reference);
      if (!live) return;
      const waitedMs = Date.now() - startedAt;
      setSeen({ lookup, waitedMs });
      const next = outcome.of(lookup, waitedMs, giveUpMs);
      if (next.kind === 'checking') timer = setTimeout(() => void ask(), pollMs);
    }
    void ask();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [source, reference, pollMs, giveUpMs, round]);

  if (!reference) return { view: { kind: 'not_found' }, checkAgain: () => {} };
  return {
    view: outcome.of(seen.lookup, seen.waitedMs, giveUpMs),
    checkAgain: () => {
      setSeen((s) => ({ ...s, waitedMs: 0 }));
      setRound((r) => r + 1);
    },
  };
}

/** A settled answer's heading takes focus, so screen readers hear the result. */
function Title({ children, focus }: { children: ReactNode; focus: boolean }) {
  return (
    <h1
      ref={(el) => {
        if (focus) el?.focus();
      }}
      tabIndex={-1}
      className="display text-[clamp(40px,8vw,64px)] leading-[0.95] outline-none"
    >
      {children}
    </h1>
  );
}

function Body({
  view,
  reference,
  checkAgain,
}: {
  view: ConfirmingView;
  reference: string;
  checkAgain: () => void;
}) {
  const help = (
    <Link href={SiteRoutes.help} className="btn btn-line">
      {copy.getHelp}
    </Link>
  );
  switch (view.kind) {
    case 'checking':
      return (
        <>
          <LoaderCircle
            className="text-link size-14 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          <Title focus={false}>{copy.checkingTitle}</Title>
          <p className="text-[17px]">{copy.checkingBody}</p>
        </>
      );
    case 'paid':
      return (
        <>
          <CircleCheck className="text-green-text size-14" aria-hidden="true" />
          <Title focus>{copy.paidTitle}</Title>
          <p className="text-[17px]">
            {view.proUntil
              ? copy.paidUntil(view.planName, shortDate(view.proUntil))
              : copy.paidNoDate(view.planName)}
          </p>
          <Link href={SiteRoutes.appHome} className="btn btn-sun">
            {copy.backToStudying}
          </Link>
        </>
      );
    case 'not_paid':
      return (
        <>
          <CircleAlert className="text-red-text size-14" aria-hidden="true" />
          <Title focus>{copy.notPaidTitle}</Title>
          <p className="text-[17px]">{copy.notPaidBody}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={SiteRoutes.proPay(view.planId ?? 'month')} className="btn btn-sun">
              {copy.tryAgain}
            </Link>
            {help}
          </div>
        </>
      );
    case 'returned':
      return (
        <>
          <CircleAlert className="size-14" aria-hidden="true" />
          <Title focus>{copy.returnedTitle(view.refunded)}</Title>
          <p className="text-[17px]">{copy.returnedBody}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={SiteRoutes.pro} className="btn btn-sun">
              {copy.seePro}
            </Link>
            {help}
          </div>
        </>
      );
    case 'review':
      return (
        <>
          <CircleAlert className="size-14" aria-hidden="true" />
          <Title focus>{copy.reviewTitle}</Title>
          <p className="text-[17px]">{copy.reviewBody}</p>
          {help}
        </>
      );
    case 'slow':
      return (
        <>
          <CircleAlert className="size-14" aria-hidden="true" />
          <Title focus>{copy.slowTitle}</Title>
          <p className="text-[17px]">{copy.slowBody}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-sun" onClick={checkAgain}>
              <RotateCcw className="size-5" aria-hidden="true" />
              {copy.checkAgain}
            </button>
            {help}
          </div>
        </>
      );
    case 'signed_out':
      return (
        <>
          <Title focus>{copy.signedOutTitle}</Title>
          <p className="text-[17px]">{copy.signedOutBody}</p>
          <Link
            href={ReturnTo.append(SiteRoutes.login, SiteRoutes.proConfirmingFor(reference))}
            className="btn btn-sun"
          >
            {checkoutContent.logInToPay}
          </Link>
        </>
      );
    case 'not_found':
      return (
        <>
          <Title focus>{copy.notFoundTitle}</Title>
          <p className="text-[17px]">{copy.notFoundBody}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={SiteRoutes.pro} className="btn btn-sun">
              {copy.seePro}
            </Link>
            {help}
          </div>
        </>
      );
  }
}

/**
 * Where the payment partner sends a student back after paying. The partner's
 * return carries no status, so this asks our API (which asks the partner)
 * until the payment is confirmed, fails or needs a person.
 */
export function ConfirmingScreen({
  reference,
  source: sourceProp,
  pollMs = 3_000,
  giveUpMs = 2 * 60 * 1000,
}: {
  /** Our payment id (Pesapal's OrderMerchantReference); empty when missing. */
  reference: string;
  source?: CheckoutSource;
  pollMs?: number;
  giveUpMs?: number;
}) {
  const [source] = useState<CheckoutSource>(() => sourceProp ?? defaultCheckoutSource());
  const { view, checkAgain } = usePaymentView(source, reference, pollMs, giveUpMs);
  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-8 px-5 pt-4 pb-10 sm:px-8">
      <Logo size={40} wordmarkClassName="text-[24px]" />
      <section aria-live="polite" className="flex flex-col items-start gap-5">
        <Body view={view} reference={reference} checkAgain={checkAgain} />
        {source.mode === 'preview' ? <NotLiveNote /> : null}
      </section>
    </div>
  );
}
