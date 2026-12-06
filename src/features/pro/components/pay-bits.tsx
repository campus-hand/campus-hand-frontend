import { CreditCard, Landmark, type LucideIcon, Smartphone, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PaymentMethod } from '../models/payment';
import type { Plan } from '../models/plan';

const METHOD_ICON: Record<PaymentMethod, { icon: LucideIcon; tile: string }> = {
  'mobile-money': { icon: Smartphone, tile: 'bg-sun text-on-sun' },
  card: { icon: CreditCard, tile: 'bg-inverse text-on-inverse' },
  chipper: { icon: Wallet, tile: 'bg-cobalt text-on-cobalt' },
  bank: { icon: Landmark, tile: 'bg-forest text-white' },
};

/** Coloured square with the method's icon. */
export function MethodIcon({ method, className }: { method: PaymentMethod; className?: string }) {
  const { icon: Icon, tile } = METHOD_ICON[method];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-11 flex-none items-center justify-center rounded-[12px]',
        tile,
        className,
      )}
    >
      <Icon className="size-[55%]" />
    </span>
  );
}

/** "Pro, 1 month · Switches on as soon as you pay · UGX 1,500" */
export function OrderSummary({ plan, detail }: { plan: Plan; detail: string }) {
  return (
    <div className="panel flex items-center justify-between gap-4 p-5">
      <div className="min-w-0">
        <p className="text-[17px] font-bold">{plan.title}</p>
        <p className="text-ink-2 text-[15px]">{detail}</p>
      </div>
      <p className="display flex-none text-[34px]">{plan.priceLabel}</p>
    </div>
  );
}

/** Numbered "how it works" steps on a sunken card. */
export function HowItWorks({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="bg-sunken flex flex-col gap-3 rounded-[18px] p-5 text-[16px]">
      {steps.map((step, i) => (
        <li key={step} className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="display text-cobalt w-4 flex-none text-[22px] leading-6"
          >
            {i + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

/** Payments are not live yet: says so wherever money would change hands. */
export function NotLiveNote() {
  return (
    <p className="bg-paper-tag-bg text-paper-tag-fg rounded-[14px] px-4 py-3 text-[14.5px] font-semibold">
      Preview: payments are not live yet. Nothing is charged and no details are sent.
    </p>
  );
}
