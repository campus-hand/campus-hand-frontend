'use client';

import { Repeat } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import { checkoutContent as copy } from '../content/checkout';
import { type AutoRenewSource, defaultAutoRenewSource } from '../models/auto-renew';
import type { CheckoutSource } from '../models/checkout';
import { type Plan, shortDate } from '../models/plan';
import { CheckoutErrorNote, type Navigate, useCheckout } from './checkout-hooks';
import { SecureNote } from './hosted-pay';
import { NotLiveNote } from './pay-bits';
import { planCatalog } from './plan-catalog';

/**
 * Visa or Mastercard. The card itself is entered on the payment partner's
 * secure page, never in Campus Hand; here the student only chooses whether
 * Pro renews by itself (week and month plans; the semester is paid once).
 * A student has one renewing card at most: when one already renews, this
 * payment is once.
 */
export function CardPay({
  plan,
  source,
  nowMs,
  compact = false,
  navigate,
  renewals: renewalsProp,
}: {
  plan: Plan;
  source: CheckoutSource;
  nowMs: number;
  compact?: boolean;
  navigate?: Navigate;
  renewals?: AutoRenewSource;
}) {
  const [renewals] = useState<AutoRenewSource>(() => renewalsProp ?? defaultAutoRenewSource());
  const [renew, setRenew] = useState(true);
  /** What already renews ("Pro, 1 week"), or null while unknown or none. */
  const [alreadyRenews, setAlreadyRenews] = useState<string | null>(null);
  const { busy, error, start } = useCheckout(source, navigate);
  const ends = shortDate(plan.endsAfter(new Date(nowMs)));
  const labelId = compact ? 'card-renew-panel-label' : 'card-renew-label';
  const canRenew = plan.cardRenews && alreadyRenews === null;
  const renews = canRenew && renew;

  useEffect(() => {
    if (!plan.cardRenews) return;
    let live = true;
    void renewals.renewing().then((result) => {
      const first = result.ok ? result.renewing[0] : undefined;
      if (live && first) setAlreadyRenews(first.title(planCatalog));
    });
    return () => {
      live = false;
    };
  }, [renewals, plan.cardRenews]);

  return (
    <div className="flex flex-col gap-5">
      <SecureNote />

      {alreadyRenews !== null ? (
        <p className="bg-sunken flex items-start gap-2.5 rounded-[18px] p-5 text-[15.5px]">
          <Repeat className="text-green-text mt-0.5 size-5 flex-none" aria-hidden="true" />
          {copy.card.alreadyRenews(alreadyRenews)}
        </p>
      ) : canRenew ? (
        <div className="bg-sunken flex flex-col gap-3 rounded-[18px] p-5">
          <div className="flex items-center justify-between gap-4">
            <p id={labelId} className="flex items-center gap-2.5 text-[17px] font-bold">
              <Repeat className="text-green-text size-5" aria-hidden="true" />
              Renew automatically
            </p>
            <label className="relative inline-flex flex-none">
              <input
                type="checkbox"
                role="switch"
                aria-labelledby={labelId}
                checked={renew}
                onChange={(e) => setRenew(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="bg-surface peer-checked:bg-forest h-10 w-[68px] rounded-full shadow-[inset_0_0_0_2px_var(--edge)] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]"
              />
              <span
                aria-hidden="true"
                className="bg-surface absolute top-1.5 left-1.5 size-7 rounded-full shadow-[inset_0_0_0_2px_var(--edge)] transition-transform peer-checked:translate-x-7"
              />
            </label>
          </div>
          <p className="text-[15.5px]" aria-live="polite">
            {renew ? (
              <>
                We charge {plan.priceLabel} to this card on {ends}, then every {plan.period}. You
                get a reminder 2 days before each charge. Turn it off any time in{' '}
                <Link href={SiteRoutes.settingsPro} className="text-link font-bold underline">
                  Settings, under Pro
                </Link>
                . {copy.card.tickRecurring}
              </>
            ) : (
              `Pro ends on ${ends} and nothing more is charged. We remind you 2 days before.`
            )}
          </p>
        </div>
      ) : (
        <p className="bg-sunken rounded-[18px] p-5 text-[15.5px]">{copy.card.oneOff(ends)}</p>
      )}

      <CheckoutErrorNote error={error} />
      {source.mode === 'preview' ? <NotLiveNote /> : null}
      <button
        type="button"
        className="btn btn-sun w-full"
        disabled={busy}
        onClick={() => void start({ plan, method: 'card', autoRenew: renews })}
      >
        {busy ? copy.opening : `Pay ${plan.priceLabel}`}
      </button>
      <p className="text-ink-2 text-center text-[14.5px]">
        Your bank may send you a code to confirm the payment.
      </p>
    </div>
  );
}
