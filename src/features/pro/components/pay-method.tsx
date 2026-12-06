'use client';

import type { ReactNode } from 'react';
import type { PaymentMethod, PaymentSource } from '../models/payment';
import type { Plan } from '../models/plan';
import { BankPay } from './bank-pay';
import { CardPay } from './card-pay';
import { ChipperPay } from './chipper-pay';
import { MobileMoneyPay } from './mobile-money-pay';

/** The form for one way to pay. */
export function PayMethod({
  method,
  plan,
  source,
  nowMs,
  compact = false,
  pollMs,
  chooseAnother,
}: {
  method: PaymentMethod;
  plan: Plan;
  source: PaymentSource;
  nowMs: number;
  compact?: boolean;
  pollMs?: number;
  chooseAnother?: ReactNode;
}) {
  switch (method) {
    case 'mobile-money':
      return (
        <MobileMoneyPay
          plan={plan}
          source={source}
          nowMs={nowMs}
          compact={compact}
          pollMs={pollMs}
        />
      );
    case 'chipper':
      return (
        <ChipperPay plan={plan} source={source} nowMs={nowMs} compact={compact} pollMs={pollMs} />
      );
    case 'card':
      return <CardPay plan={plan} source={source} nowMs={nowMs} compact={compact} />;
    case 'bank':
      return (
        <BankPay plan={plan} source={source} compact={compact} onChooseAnother={chooseAnother} />
      );
  }
}
