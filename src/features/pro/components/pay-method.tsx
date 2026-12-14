'use client';

import type { ReactNode } from 'react';
import type { AutoRenewSource } from '../models/auto-renew';
import type { CheckoutSource } from '../models/checkout';
import type { PaymentMethod, PaymentSource } from '../models/payment';
import type { Plan } from '../models/plan';
import { CardPay } from './card-pay';
import type { Navigate } from './checkout-hooks';
import { ChipperPay } from './chipper-pay';
import { HostedBankPay, HostedMobileMoneyPay } from './hosted-pay';

/**
 * The form for one way to pay. Mobile Money, card and bank go to the payment
 * partner's page (`checkout`); Chipper Cash, hidden at launch, keeps its
 * in-app request (`source`).
 */
export function PayMethod({
  method,
  plan,
  checkout,
  source,
  nowMs,
  compact = false,
  pollMs,
  chooseAnother,
  navigate,
  renewals,
}: {
  method: PaymentMethod;
  plan: Plan;
  checkout: CheckoutSource;
  source: PaymentSource;
  nowMs: number;
  compact?: boolean;
  pollMs?: number;
  chooseAnother?: ReactNode;
  navigate?: Navigate;
  /** Card only: whether a card already renews Pro. */
  renewals?: AutoRenewSource;
}) {
  switch (method) {
    case 'mobile-money':
      return (
        <HostedMobileMoneyPay plan={plan} source={checkout} compact={compact} navigate={navigate} />
      );
    case 'chipper':
      return (
        <ChipperPay plan={plan} source={source} nowMs={nowMs} compact={compact} pollMs={pollMs} />
      );
    case 'card':
      return (
        <CardPay
          plan={plan}
          source={checkout}
          nowMs={nowMs}
          compact={compact}
          navigate={navigate}
          renewals={renewals}
        />
      );
    case 'bank':
      return (
        <HostedBankPay
          plan={plan}
          source={checkout}
          compact={compact}
          chooseAnother={chooseAnother}
          navigate={navigate}
        />
      );
  }
}
