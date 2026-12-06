'use client';

import { AtSign } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { TextField } from '@/features/auth/components/fields';
import { cn } from '@/lib/utils';
import { type PaymentRequest, type PaymentSource, parseChipperTag } from '../models/payment';
import type { Plan } from '../models/plan';
import { PaidState, useApproval, WaitingPill } from './approval-wait';
import { HowItWorks, NotLiveNote } from './pay-bits';

/** Chipper Cash: enter your tag, approve the request in the Chipper app. */
export function ChipperPay({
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
  compact?: boolean;
}) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string>();
  const [tag, setTag] = useState<string | null>(null);
  const [request, setRequest] = useState<PaymentRequest | null>(null);
  const { status, secondsLeft } = useApproval(request, source, pollMs);

  async function send(to: string) {
    setRequest(await source.requestChipper(plan, to));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseChipperTag(input);
    if (!parsed) {
      setError('Enter your Chipper tag: letters, numbers, dots or underscores.');
      return;
    }
    setError(undefined);
    setTag(parsed);
    void send(parsed);
  }

  if (status === 'paid') return <PaidState plan={plan} nowMs={nowMs} />;

  const heading = cn('display', compact ? 'text-[34px]' : 'text-[clamp(40px,9vw,56px)]');

  if (tag && request) {
    const ended = status === 'expired' || status === 'failed';
    return (
      <section aria-labelledby="chipper-wait-h" className="flex flex-col gap-5">
        <h2 id="chipper-wait-h" className={heading}>
          {ended ? 'No approval yet' : 'Open Chipper'}
        </h2>
        <p className="text-[17px]" aria-live="polite">
          {ended ? (
            <>The request to @{tag} ran out of time. Nothing was charged.</>
          ) : (
            <>
              We sent a request to <strong>@{tag}</strong>. Approve{' '}
              <strong>{plan.priceLabel}</strong> to Campus Hand in your Chipper app.
            </>
          )}
        </p>
        {ended ? null : <WaitingPill secondsLeft={secondsLeft} />}
        <NotLiveNote />
        <button type="button" className="btn btn-line w-full" onClick={() => void send(tag)}>
          Send the request again
        </button>
        <button
          type="button"
          className="text-link min-h-11 self-center text-[17px] font-bold"
          onClick={() => {
            setRequest(null);
            setTag(null);
          }}
        >
          Use a different tag
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <h2 className={heading}>Approve it in Chipper</h2>
      <TextField
        id={compact ? 'chipper-tag-panel' : 'chipper-tag'}
        label="Your Chipper tag"
        icon={AtSign}
        placeholder="yourtag"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="The tag people use to send you money on Chipper."
        value={input}
        onChange={(e) => setInput(e.target.value)}
        error={error}
      />
      <HowItWorks
        steps={[
          'We send a payment request to your Chipper app.',
          `Open Chipper and approve ${plan.priceLabel} to Campus Hand.`,
          'Pro switches on straight away.',
        ]}
      />
      <NotLiveNote />
      <button type="submit" className="btn btn-sun w-full">
        Send payment request
      </button>
      <p className="text-ink-2 text-center text-[14.5px]">
        Chipper Cash payments don&apos;t renew by themselves. We remind you 2 days before Pro ends.
      </p>
    </form>
  );
}
