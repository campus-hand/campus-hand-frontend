'use client';

import { Lock } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { TextField } from '@/features/auth/components/fields';
import { cn } from '@/lib/utils';
import { checkoutContent as copy } from '../content/checkout';
import type { CheckoutSource } from '../models/checkout';
import { MobileNumber } from '../models/payment';
import type { Plan } from '../models/plan';
import { CheckoutErrorNote, type Navigate, useCheckout } from './checkout-hooks';
import { HowItWorks, NotLiveNote } from './pay-bits';

/** "Total UGX 1,500" above the pay button. */
function Total({ plan }: { plan: Plan }) {
  return (
    <div className="border-rule flex items-end justify-between border-t-2 pt-4">
      <span className="text-ink-2 text-[16px]">Total</span>
      <span className="display text-[34px]">{plan.priceLabel}</span>
    </div>
  );
}

/** The lock line: the partner's page takes the PIN or card, never Campus Hand. */
export function SecureNote() {
  return (
    <p className="text-ink-2 flex items-start gap-2.5 text-[15.5px]">
      <Lock className="mt-0.5 size-5 flex-none" aria-hidden="true" />
      {copy.secureNote}
    </p>
  );
}

/**
 * Mobile Money on the partner's page: an optional number to fill in there,
 * then "Continue to Pesapal". The in-app "check your phone" prompt
 * (MobileMoneyPay) waits on a decision and is not used.
 */
export function HostedMobileMoneyPay({
  plan,
  source,
  compact = false,
  navigate,
}: {
  plan: Plan;
  source: CheckoutSource;
  compact?: boolean;
  navigate?: Navigate;
}) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const { busy, error, start } = useCheckout(source, navigate);

  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = input.trim();
    const phone = typed ? MobileNumber.parse(typed) : null;
    if (typed && !phone) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    void start({ plan, method: 'mobile-money', phone });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <TextField
        id={compact ? 'momo-number-panel' : 'momo-number'}
        label={copy.mobileMoney.numberLabel}
        hint={copy.mobileMoney.numberHint}
        prefix={<span className="text-ink-2 font-bold">+256</span>}
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="772 123 456"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        error={invalid ? copy.mobileMoney.numberError : undefined}
      />
      <HowItWorks steps={copy.mobileMoney.steps} />
      <Total plan={plan} />
      <CheckoutErrorNote error={error} />
      {source.mode === 'preview' ? <NotLiveNote /> : null}
      <button type="submit" className="btn btn-sun w-full" disabled={busy}>
        {busy ? copy.opening : copy.continueLabel}
      </button>
      <p className="text-ink-2 text-center text-[14.5px]">{copy.mobileMoney.footnote}</p>
    </form>
  );
}

/** Bank or mobile banking, chosen on the partner's page. */
export function HostedBankPay({
  plan,
  source,
  compact = false,
  chooseAnother,
  navigate,
}: {
  plan: Plan;
  source: CheckoutSource;
  compact?: boolean;
  chooseAnother?: ReactNode;
  navigate?: Navigate;
}) {
  const { busy, error, start } = useCheckout(source, navigate);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className={cn('display', compact ? 'text-[34px]' : 'text-[clamp(40px,9vw,56px)]')}>
          {copy.bank.heading}
        </h2>
        <p className="text-ink-2 mt-1 text-[17px]">{copy.bank.body}</p>
      </div>
      <HowItWorks steps={copy.bank.steps} />
      <Total plan={plan} />
      <CheckoutErrorNote error={error} />
      {source.mode === 'preview' ? <NotLiveNote /> : null}
      <button
        type="button"
        className="btn btn-sun w-full"
        disabled={busy}
        onClick={() => void start({ plan, method: 'bank' })}
      >
        {busy ? copy.opening : copy.continueLabel}
      </button>
      {chooseAnother}
      <p className="text-ink-2 text-center text-[14.5px]">{copy.bank.footnote}</p>
    </div>
  );
}
