'use client';

import { Lock, Repeat } from 'lucide-react';
import { useState } from 'react';
import type { PaymentSource } from '../models/payment';
import { type Plan, shortDate } from '../models/plan';
import { NotLiveNote } from './pay-bits';

/**
 * Visa or Mastercard. The card itself is entered on the payment partner's
 * secure page, never in Campus Hand; here the student only chooses whether
 * Pro renews by itself.
 */
export function CardPay({
  plan,
  source,
  nowMs,
  compact = false,
}: {
  plan: Plan;
  source: PaymentSource;
  nowMs: number;
  compact?: boolean;
}) {
  const [renew, setRenew] = useState(true);
  const [state, setState] = useState<'choosing' | 'opening' | 'not-live'>('choosing');
  const ends = shortDate(plan.endsAfter(new Date(nowMs)));
  const labelId = compact ? 'card-renew-panel-label' : 'card-renew-label';

  async function pay() {
    setState('opening');
    const { redirectUrl } = await source.startCard(plan, renew);
    if (redirectUrl) window.location.assign(redirectUrl);
    else setState('not-live');
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-ink-2 flex items-start gap-2.5 text-[16px]">
        <Lock className="mt-0.5 size-5 flex-none" aria-hidden="true" />
        Card details go straight to our payment partner. You type them on its secure page, and
        Campus Hand never sees your card number.
      </p>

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
          {renew
            ? `We charge ${plan.priceLabel} to this card on ${ends}, then every ${plan.period}. You get a reminder 2 days before each charge. Turn it off any time in Settings, under Pro.`
            : `Pro ends on ${ends} and nothing more is charged. We remind you 2 days before.`}
        </p>
      </div>

      {state === 'not-live' ? (
        <p role="status" className="notice">
          Card payments open once our payment partner is connected. Nothing was charged. Use another
          way to pay for now.
        </p>
      ) : (
        <NotLiveNote />
      )}
      <button
        type="button"
        className="btn btn-sun w-full"
        disabled={state === 'opening'}
        onClick={() => void pay()}
      >
        {state === 'opening' ? 'Opening…' : `Pay ${plan.priceLabel}`}
      </button>
      <p className="text-ink-2 text-center text-[14.5px]">
        Your bank may send you a code to confirm the payment.
      </p>
    </div>
  );
}
