import { ArrowLeft, ChevronRight, Lock, Repeat } from 'lucide-react';
import Link from 'next/link';
import { SiteRoutes } from '@/lib/routes';
import { PAYMENT_METHODS } from '../models/payment';
import type { Plan } from '../models/plan';
import { MethodIcon, OrderSummary } from './pay-bits';

/** Top bar for the payment screens: back arrow and the screen's title. */
export function PayTopBar({
  back,
  title,
}: {
  back: { href: string; label: string };
  title: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <Link
        href={back.href}
        aria-label={back.label}
        className="hover:bg-sunken -ml-2 flex size-11 flex-none items-center justify-center rounded-full"
      >
        <ArrowLeft className="size-6" aria-hidden="true" />
      </Link>
      <h1 className="text-[20px] font-bold">{title}</h1>
    </div>
  );
}

/** "How do you want to pay?": one card per way to pay. */
export function ChooseMethodScreen({ plan }: { plan: Plan }) {
  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-6 px-5 pt-4 pb-10 sm:px-8">
      <PayTopBar
        back={{ href: SiteRoutes.proPlan(plan.id), label: 'Back to Pro' }}
        title="Choose how to pay"
      />
      <OrderSummary plan={plan} detail="Switches on as soon as you pay" />
      <h2 className="display text-[clamp(44px,11vw,64px)] leading-[0.95]">
        How do you want to pay?
      </h2>
      <ul className="flex flex-col gap-4">
        {PAYMENT_METHODS.map((m) => (
          <li key={m.id}>
            <Link
              href={SiteRoutes.proPayWith(m.id, plan.id)}
              className="panel flex items-center gap-4 p-4 transition-transform hover:-translate-y-0.5"
            >
              <MethodIcon method={m.id} className="size-14" />
              <span className="min-w-0 flex-1">
                <span className="block text-[18px] font-bold">{m.title}</span>
                <span className="text-ink-2 block text-[15.5px]">{m.body}</span>
              </span>
              <ChevronRight className="size-6 flex-none" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="text-ink-2 flex flex-col gap-3 text-[15.5px]">
        <p className="flex items-start gap-3">
          <Lock className="mt-0.5 size-5 flex-none" aria-hidden="true" />
          Payments go through our payment partner. Campus Hand never sees your card number or PIN.
        </p>
        <p className="flex items-start gap-3">
          <Repeat className="mt-0.5 size-5 flex-none" aria-hidden="true" />
          Only card payments renew by themselves. For every other way, we remind you 2 days before
          Pro ends.
        </p>
      </div>
    </div>
  );
}
