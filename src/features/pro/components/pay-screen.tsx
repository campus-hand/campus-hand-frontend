'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ConfirmEmailNudge } from '@/features/auth/components/confirm-email-nudge';
import { SiteRoutes } from '@/lib/routes';
import type { AutoRenewSource } from '../models/auto-renew';
import type { CheckoutSource } from '../models/checkout';
import type { PaymentMethod, PaymentSource } from '../models/payment';
import type { PlanId } from '../models/plan';
import { PreviewPaymentSource } from '../models/preview-payment-source';
import { defaultCheckoutSource, type Navigate } from './checkout-hooks';
import { PayTopBar } from './choose-method-screen';
import { OrderSummary } from './pay-bits';
import { PayMethod } from './pay-method';
import { planCatalog } from './plan-catalog';

const TITLE: Record<PaymentMethod, string> = {
  'mobile-money': 'Pay with Mobile Money',
  card: 'Pay by card',
  chipper: 'Pay with Chipper Cash',
  bank: 'Pay by bank',
};

const SUMMARY: Record<PaymentMethod, string> = {
  'mobile-money': 'MTN MoMo or Airtel Money',
  card: 'Visa or Mastercard',
  chipper: 'Paid from your Chipper wallet',
  bank: 'Bank or mobile banking',
};

/** One way to pay, full screen (phones, and anyone who follows a link). */
export function PayScreen({
  method,
  planId,
  nowMs,
  checkout: checkoutProp,
  source: sourceProp,
  pollMs,
  navigate,
  renewals,
}: {
  method: PaymentMethod;
  planId: PlanId;
  nowMs: number;
  checkout?: CheckoutSource;
  source?: PaymentSource;
  pollMs?: number;
  navigate?: Navigate;
  renewals?: AutoRenewSource;
}) {
  const [checkout] = useState<CheckoutSource>(() => checkoutProp ?? defaultCheckoutSource());
  const [source] = useState<PaymentSource>(() => sourceProp ?? new PreviewPaymentSource());
  const plan = planCatalog.find(planId);
  const chooseHref = SiteRoutes.proPay(plan.id);
  return (
    <>
      {/* The partner emails the receipt, so a confirmed email matters here. */}
      <ConfirmEmailNudge variant="slim" />
      <div className="mx-auto flex max-w-[640px] flex-col gap-6 px-5 pt-4 pb-10 sm:px-8">
        <PayTopBar back={{ href: chooseHref, label: 'Choose how to pay' }} title={TITLE[method]} />
        <OrderSummary plan={plan} detail={SUMMARY[method]} />
        <PayMethod
          method={method}
          plan={plan}
          checkout={checkout}
          source={source}
          nowMs={nowMs}
          pollMs={pollMs}
          navigate={navigate}
          renewals={renewals}
          chooseAnother={
            <Link
              href={chooseHref}
              className="text-link min-h-11 self-center text-[17px] font-bold"
            >
              Choose another way to pay
            </Link>
          }
        />
      </div>
    </>
  );
}
