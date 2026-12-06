'use client';

import { Check, Clock, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BANK_ACCOUNT } from '../content/plans';
import type { PaymentSource } from '../models/payment';
import type { Plan } from '../models/plan';
import { NotLiveNote } from './pay-bits';

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
      className="hover:bg-sunken flex size-11 flex-none items-center justify-center rounded-full"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      {copied ? (
        <Check className="text-green-text size-5" aria-hidden="true" />
      ) : (
        <Copy className="size-5" aria-hidden="true" />
      )}
    </button>
  );
}

/** Bank transfer: the account, the exact amount and a reference to write on the transfer. */
export function BankPay({
  plan,
  source,
  compact = false,
  onChooseAnother,
}: {
  plan: Plan;
  source: PaymentSource;
  compact?: boolean;
  /** "Choose another way to pay". */
  onChooseAnother?: React.ReactNode;
}) {
  const [reference, setReference] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let live = true;
    void source.bankReference(plan).then((r) => live && setReference(r));
    return () => {
      live = false;
    };
  }, [source, plan]);

  if (sent && reference) {
    return (
      <section role="status" className="flex flex-col items-start gap-4">
        <h2
          ref={(el) => el?.focus()}
          tabIndex={-1}
          className="display text-[clamp(36px,8vw,52px)] outline-none"
        >
          We&apos;re watching for it
        </h2>
        <p className="text-[17px]">
          {plan.title} switches on when your transfer with reference <strong>{reference}</strong>{' '}
          reaches us, usually within a working day. We will tell you when it does.
        </p>
        <NotLiveNote />
      </section>
    );
  }

  const rows: { label: string; value: string; copy?: boolean; highlight?: boolean }[] = [
    { label: 'Bank', value: BANK_ACCOUNT.bank },
    { label: 'Account name', value: BANK_ACCOUNT.accountName },
    { label: 'Account number', value: BANK_ACCOUNT.accountNumber, copy: true },
    { label: 'Amount', value: plan.priceLabel },
    { label: 'Reference', value: reference ?? '…', copy: reference !== null, highlight: true },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className={compact ? 'display text-[34px]' : 'display text-[clamp(40px,9vw,56px)]'}>
          Send exactly {plan.priceLabel}
        </h2>
        <p className="text-ink-2 mt-1 text-[17px]">
          Use your bank app or any branch. {plan.title}, switches on when the money reaches us.
        </p>
      </div>
      <dl className="panel divide-rule flex flex-col divide-y-2 px-5">
        {rows.map((row) => (
          <div key={row.label} className="flex min-h-16 items-center justify-between gap-3 py-2">
            <dt className="text-ink-2 text-[16px]">{row.label}</dt>
            <dd className="flex items-center gap-1">
              <span
                className={
                  row.highlight
                    ? 'bg-sun text-on-sun display rounded-[10px] px-3 py-1 text-[28px]'
                    : 'text-right text-[17px] font-bold'
                }
              >
                {row.value}
              </span>
              {row.copy ? <CopyButton value={row.value} label={row.label} /> : null}
            </dd>
          </div>
        ))}
      </dl>
      <p className="notice notice-error">
        Write this reference in the transfer, or we can&apos;t tell the payment is yours. It works
        for 7 days.
      </p>
      <p className="bg-note-bg text-note-fg flex items-start gap-2.5 rounded-[16px] p-4 text-[16px] font-semibold">
        <Clock className="mt-0.5 size-5 flex-none" aria-hidden="true" />
        Transfers usually arrive within one working day.
      </p>
      <NotLiveNote />
      <button
        type="button"
        className="btn btn-sun w-full"
        disabled={!reference}
        onClick={() => {
          if (!reference) return;
          void source.confirmBankTransfer(reference).then(() => setSent(true));
        }}
      >
        I&apos;ve sent the money
      </button>
      {onChooseAnother}
      <p className="text-ink-2 text-center text-[14.5px]">
        Your bank may charge its own transfer fee.
      </p>
    </div>
  );
}
