'use client';

import { type FormEvent, useState } from 'react';
import { TextField } from '@/features/auth/components/fields';
import { cn } from '@/lib/utils';
import {
  type MobileNetwork,
  MobileNumber,
  NETWORK_LABEL,
  type PaymentRequest,
  type PaymentSource,
} from '../models/payment';
import type { Plan } from '../models/plan';
import { PaidState, useApproval, WaitingPill } from './approval-wait';
import { HowItWorks, NotLiveNote } from './pay-bits';

/** Mobile Money: choose the network, enter the number, approve on the phone. */
export function MobileMoneyPay({
  plan,
  source,
  nowMs,
  pollMs = 2000,
  compact = false,
}: {
  plan: Plan;
  source: PaymentSource;
  nowMs: number;
  pollMs?: number;
  /** Inside the desktop "Pay with" panel: smaller heading. */
  compact?: boolean;
}) {
  const [network, setNetwork] = useState<MobileNetwork>('mtn');
  const [input, setInput] = useState('');
  const [error, setError] = useState<string>();
  const [number, setNumber] = useState<MobileNumber | null>(null);
  const [request, setRequest] = useState<PaymentRequest | null>(null);
  const [sending, setSending] = useState(false);
  const { status, secondsLeft } = useApproval(request, source, pollMs);

  async function send(to: MobileNumber) {
    setSending(true);
    setRequest(await source.requestMobileMoney(plan, to));
    setSending(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = MobileNumber.parse(input);
    if (!parsed) {
      setError('Enter a mobile number like 0772 123 456.');
      return;
    }
    if (parsed.network && parsed.network !== network) {
      setError(
        `That looks like an ${NETWORK_LABEL[parsed.network]} number. Choose it above, or check the number.`,
      );
      return;
    }
    setError(undefined);
    setNumber(parsed);
    void send(parsed);
  }

  if (status === 'paid') return <PaidState plan={plan} nowMs={nowMs} />;

  if (number && request) {
    const ended = status === 'expired' || status === 'failed';
    return (
      <section aria-labelledby="momo-wait-h" className="flex flex-col gap-5 text-center">
        <div
          aria-hidden="true"
          className="mx-auto flex h-36 w-24 flex-col justify-center gap-2 rounded-[18px] border-[6px] border-[var(--edge)] p-3"
        >
          <span className="bg-rule h-1.5 w-full rounded-full" />
          <span className="bg-rule h-1.5 w-2/3 rounded-full" />
          <span className="mt-2 flex gap-1">
            <span className="bg-cobalt h-1.5 w-3 rounded-full" />
            <span className="bg-cobalt h-1.5 w-3 rounded-full" />
            <span className="bg-rule h-1.5 w-3 rounded-full" />
          </span>
        </div>
        <h2
          id="momo-wait-h"
          className={cn('display', compact ? 'text-[34px]' : 'text-[clamp(40px,9vw,56px)]')}
        >
          {ended ? 'No approval yet' : 'Check your phone'}
        </h2>
        <p className="text-[17px]" aria-live="polite">
          {ended ? (
            <>The request to {number.display} ran out of time. Nothing was charged.</>
          ) : (
            <>
              We sent a payment request to <strong>{number.display}</strong>. Enter your Mobile
              Money PIN to approve <strong>{plan.priceLabel}</strong> to Campus Hand.
            </>
          )}
        </p>
        {ended ? null : <WaitingPill secondsLeft={secondsLeft} />}
        <NotLiveNote />
        <p className="text-ink-2 text-[15px]">
          No request? Make sure the phone is on and has network, then send it again.
        </p>
        <button
          type="button"
          className="btn btn-line w-full"
          disabled={sending}
          onClick={() => void send(number)}
        >
          Send the request again
        </button>
        <button
          type="button"
          className="text-link min-h-11 self-center text-[17px] font-bold"
          onClick={() => {
            setRequest(null);
            setNumber(null);
          }}
        >
          Use a different number
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-[16px] font-bold">Network</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {(['mtn', 'airtel'] as const).map((n) => (
            <label
              key={n}
              className={cn(
                'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[14px] px-3 text-[16px] font-bold',
                network === n
                  ? 'bg-note-bg text-note-fg shadow-[inset_0_0_0_2.5px_var(--cobalt)]'
                  : 'bg-surface shadow-[inset_0_0_0_2px_var(--edge)]',
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]',
              )}
            >
              <input
                type="radio"
                name="network"
                value={n}
                checked={network === n}
                onChange={() => setNetwork(n)}
                className="sr-only"
              />
              {NETWORK_LABEL[n]}
            </label>
          ))}
        </div>
      </fieldset>
      <TextField
        id={compact ? 'momo-number-panel' : 'momo-number'}
        label={network === 'mtn' ? 'MTN number' : 'Airtel number'}
        prefix={<span className="text-ink-2 font-bold">+256</span>}
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="772 123 456"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        error={error}
      />
      <HowItWorks
        steps={[
          'We send a payment request to your phone.',
          'Enter your Mobile Money PIN to approve it.',
          'Pro switches on straight away.',
        ]}
      />
      <div className="border-rule flex items-end justify-between border-t-2 pt-4">
        <span className="text-ink-2 text-[16px]">Total</span>
        <span className="display text-[34px]">{plan.priceLabel}</span>
      </div>
      <NotLiveNote />
      <button type="submit" className="btn btn-sun w-full" disabled={sending}>
        {sending ? 'Sending…' : 'Send payment request'}
      </button>
      <p className="text-ink-2 text-center text-[14.5px]">
        Mobile Money does not renew by itself. We remind you 2 days before Pro ends.
      </p>
    </form>
  );
}
