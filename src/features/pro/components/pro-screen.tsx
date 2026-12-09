'use client';

import { CircleCheck, Clock, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { useAccount } from '@/features/auth/components/account-context';
import { PLAN_COMPARISON } from '../content/plans';
import type { CheckoutSource } from '../models/checkout';
import { OFFERED_METHODS, type PaymentMethod, type PaymentSource } from '../models/payment';
import { type PlanId, shortDate } from '../models/plan';
import { PreviewPaymentSource } from '../models/preview-payment-source';
import { defaultCheckoutSource, type Navigate } from './checkout-hooks';
import { MethodIcon } from './pay-bits';
import { PayMethod } from './pay-method';
import { planCatalog } from './plan-catalog';

/** Pro: why it helps, the plans, and (from lg up) the "Pay with" panel beside them. */
export function ProScreen({
  planId,
  credits,
  isPro,
  nowMs,
  checkout: checkoutProp,
  source: sourceProp,
  pollMs,
  navigate,
}: {
  planId: PlanId;
  credits: { left: number; perRefill: number };
  /** From the server's viewer (preview); the signed-in account's /me wins once loaded. */
  isPro: boolean;
  nowMs: number;
  checkout?: CheckoutSource;
  source?: PaymentSource;
  pollMs?: number;
  navigate?: Navigate;
}) {
  const [checkout] = useState<CheckoutSource>(() => checkoutProp ?? defaultCheckoutSource());
  const [source] = useState<PaymentSource>(() => sourceProp ?? new PreviewPaymentSource());
  const [selected, setSelected] = useState<PlanId>(planId);
  const [method, setMethod] = useState<PaymentMethod>('mobile-money');
  const account = useAccount();
  const plan = planCatalog.find(selected);
  const usedUp = credits.left <= 0;
  const proUntil = account?.hasProAt(new Date(nowMs)) ? account.proUntil : null;
  const hasPro = proUntil !== null || isPro;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 pt-4 pb-40 sm:px-8 lg:pb-12">
      <div className="flex items-center justify-between gap-4">
        <Logo className="hidden lg:inline-flex" size={44} wordmarkClassName="text-[26px]" />
        <Link
          href={SiteRoutes.appHome}
          aria-label="Close"
          className="btn btn-line ml-auto size-12 min-h-12 px-0"
        >
          <X className="size-6" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_400px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-7">
          <header className="flex flex-col items-start gap-4">
            {hasPro ? (
              <div className="flex flex-col items-start gap-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="tag tag-daily h-auto min-h-9 gap-2 px-3.5 text-[15px]">
                    <CircleCheck className="size-4" aria-hidden="true" />
                    {proUntil ? `You have Pro until ${shortDate(proUntil)}` : 'You have Pro'}
                  </p>
                  <Link
                    href={SiteRoutes.settingsPro}
                    className="text-link inline-flex min-h-11 items-center text-[15.5px] font-bold underline"
                  >
                    Manage Pro
                  </Link>
                </div>
                {proUntil ? (
                  <p className="text-ink-2 text-[15.5px]">
                    Buying again adds the days on after {shortDate(proUntil)}.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="tag tag-paper h-auto min-h-9 gap-2 px-3.5 text-[15px]">
                <Clock className="size-4" aria-hidden="true" />
                {usedUp
                  ? `Your ${credits.perRefill} free credits are used up`
                  : `${credits.left} of ${credits.perRefill} free credits left`}
              </p>
            )}
            <h1 className="display text-[clamp(48px,7.5vw,84px)] leading-[0.92]">
              Keep studying without the wait
            </h1>
            <p className="text-ink-2 text-[18px]">
              {usedUp ? 'Your free credits refill every 5 hours. ' : ''}Pro gives you a monthly pool
              of Magezi credits, and works offline inside the app.
            </p>
          </header>

          <table className="w-full border-collapse text-left text-[16px]">
            <caption className="sr-only">Free and Pro compared</caption>
            <thead>
              <tr className="border-rule border-b-2">
                <th scope="col" className="py-3 pr-3 font-normal">
                  <span className="sr-only">Feature</span>
                </th>
                <th scope="col" className="text-ink-2 w-[26%] py-3 pr-3 font-bold">
                  Free
                </th>
                <th scope="col" className="text-link w-[30%] py-3 font-bold">
                  Pro
                </th>
              </tr>
            </thead>
            <tbody>
              {PLAN_COMPARISON.map((row) => (
                <tr key={row.feature} className="border-rule border-b-2">
                  <th scope="row" className="py-3.5 pr-3 font-normal">
                    {row.feature}
                  </th>
                  <td className="text-ink-2 py-3.5 pr-3">{row.free}</td>
                  <td className="py-3.5 font-bold">{row.pro}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Choose a plan</legend>
            <div className="grid gap-3 md:grid-cols-3">
              {planCatalog.plans.map((p) => {
                const on = p.id === selected;
                return (
                  <label
                    key={p.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-4 rounded-[20px] p-4 md:flex-wrap',
                      on
                        ? 'bg-note-bg shadow-[inset_0_0_0_2.5px_var(--cobalt)]'
                        : 'bg-surface shadow-[inset_0_0_0_2px_var(--edge)]',
                      'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]',
                    )}
                  >
                    <input
                      type="radio"
                      name="plan"
                      value={p.id}
                      checked={on}
                      onChange={() => setSelected(p.id)}
                      className="accent-cobalt size-6 flex-none"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-bold">{p.label}</span>
                      <span className="text-ink-2 block text-[14.5px]">{p.detail}</span>
                    </span>
                    <span className="display text-[30px] md:w-full md:pl-10">{p.priceLabel}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        <aside
          aria-labelledby="pay-with-h"
          className="panel hidden flex-col gap-5 p-6 lg:sticky lg:top-6 lg:flex"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="pay-with-h" className="display text-[34px]">
              Pay with
            </h2>
            <p className="text-ink-2 text-[14.5px]">{plan.title}</p>
          </div>
          <fieldset className="flex flex-col gap-2.5">
            <legend className="sr-only">Way to pay</legend>
            {OFFERED_METHODS.map((m) => {
              const on = m.id === method;
              return (
                <label
                  key={m.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-[14px] p-3',
                    on
                      ? 'shadow-[inset_0_0_0_2.5px_var(--cobalt)]'
                      : 'shadow-[inset_0_0_0_2px_var(--edge)]',
                    'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]',
                  )}
                >
                  <input
                    type="radio"
                    name="method"
                    value={m.id}
                    checked={on}
                    onChange={() => setMethod(m.id)}
                    className="sr-only"
                  />
                  <MethodIcon method={m.id} className="size-9" />
                  <span className="min-w-0">
                    <span className="block text-[15.5px] font-bold">{m.title}</span>
                    <span className="text-ink-2 block text-[13.5px]">{m.short}</span>
                  </span>
                  {on ? (
                    <CircleCheck className="text-link ml-auto size-5" aria-hidden="true" />
                  ) : null}
                </label>
              );
            })}
          </fieldset>
          <PayMethod
            key={`${method}-${plan.id}`}
            method={method}
            plan={plan}
            checkout={checkout}
            source={source}
            nowMs={nowMs}
            pollMs={pollMs}
            navigate={navigate}
            compact
          />
        </aside>
      </div>

      <div className="bg-paper border-rule fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t-2 px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] lg:hidden">
        <Link href={SiteRoutes.proPay(plan.id)} className="btn btn-sun w-full">
          Choose how to pay
        </Link>
        <p className="text-ink-2 text-center text-[14.5px]">Mobile Money, card or bank.</p>
      </div>
    </div>
  );
}
