import type { Plan } from './plan';

export type PaymentMethod = 'mobile-money' | 'card' | 'chipper' | 'bank';

/** The ways to pay the payment partner's checkout page offers (all but Chipper). */
export type CheckoutMethod = Exclude<PaymentMethod, 'chipper'>;

// Method lines for paying on Pesapal's page (approved by the owner).
export const PAYMENT_METHODS: readonly {
  id: PaymentMethod;
  title: string;
  body: string;
  /** Short line for the desktop "Pay with" list. */
  short: string;
  /**
   * Offered at launch. Chipper Cash is hidden (owner's decision: Pesapal in
   * Uganda has no Chipper button); its screens stay for later.
   */
  offered: boolean;
}[] = [
  {
    id: 'mobile-money',
    title: 'Mobile Money',
    body: 'MTN MoMo or Airtel Money. Approve with your PIN.',
    short: 'MTN MoMo or Airtel Money',
    offered: true,
  },
  {
    id: 'card',
    title: 'Visa or Mastercard',
    body: 'Bank or virtual card. Week and month plans can renew by themselves.',
    short: 'Week and month can renew by themselves',
    offered: true,
  },
  {
    id: 'chipper',
    title: 'Chipper Cash',
    body: 'Approve the payment in your Chipper app.',
    short: 'Approve it in your Chipper app',
    offered: false,
  },
  {
    id: 'bank',
    title: 'Bank transfer',
    body: 'From your bank or mobile banking, on our payment partner’s page.',
    short: 'Bank or mobile banking',
    offered: true,
  },
];

/** The ways to pay students can choose now. */
export const OFFERED_METHODS = PAYMENT_METHODS.filter((m) => m.offered);

export function isPaymentMethod(value: string): value is PaymentMethod {
  return PAYMENT_METHODS.some((m) => m.id === value);
}

/** A way to pay that is offered now (the pay page 404s for the rest). */
export function isOfferedMethod(value: string): value is CheckoutMethod {
  return OFFERED_METHODS.some((m) => m.id === value);
}

export type MobileNetwork = 'mtn' | 'airtel';

/** A Ugandan mobile number, read from what a student types. */
export class MobileNumber {
  private constructor(
    /** "772123456": nine digits after +256. */
    readonly national: string,
  ) {}

  /** Accepts 0772 123 456, 772123456, +256 772 123 456 or 256772123456. */
  static parse(input: string): MobileNumber | null {
    let digits = input.replace(/[\s()-]/g, '');
    if (digits.startsWith('+')) digits = digits.slice(1);
    if (!/^\d+$/.test(digits)) return null;
    if (digits.startsWith('256')) digits = digits.slice(3);
    else if (digits.startsWith('0')) digits = digits.slice(1);
    return /^7\d{8}$/.test(digits) ? new MobileNumber(digits) : null;
  }

  /** MTN: 76, 77, 78, 79; Airtel: 70, 74, 75. Null when it can't tell. */
  get network(): MobileNetwork | null {
    const prefix = this.national.slice(0, 2);
    if (['76', '77', '78', '79'].includes(prefix)) return 'mtn';
    if (['70', '74', '75'].includes(prefix)) return 'airtel';
    return null;
  }

  /** "0772 123 456" */
  get display(): string {
    const n = this.national;
    return `0${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  }

  /** "+256772123456" */
  get international(): string {
    return `+256${this.national}`;
  }
}

export const NETWORK_LABEL: Record<MobileNetwork, string> = {
  mtn: 'MTN MoMo',
  airtel: 'Airtel Money',
};

/** A Chipper Cash tag: letters, numbers, dots or underscores; the @ is optional. */
export function parseChipperTag(input: string): string | null {
  const tag = input.trim().replace(/^@/, '');
  return /^[a-z0-9._]{3,30}$/i.test(tag) ? tag.toLowerCase() : null;
}

/** "1:42" */
export function countdownLabel(secondsLeft: number): string {
  const s = Math.max(0, Math.ceil(secondsLeft));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Where a payment request stands. */
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired';

export interface PaymentRequest {
  readonly id: string;
  /** When the student's approval window closes (ms since epoch). */
  readonly expiresAtMs: number;
}

/**
 * In-app payment requests: a prompt sent straight to the phone (Mobile Money,
 * Chipper). Not used at launch: payments go
 * through the partner's own page (CheckoutSource) until the direct prompt is
 * decided. Kept, with its screens, for then. Preview only.
 */
export interface PaymentSource {
  requestMobileMoney(plan: Plan, number: MobileNumber): Promise<PaymentRequest>;
  requestChipper(plan: Plan, tag: string): Promise<PaymentRequest>;
  status(requestId: string): Promise<PaymentStatus>;
}

/** How long a student has to approve a Mobile Money or Chipper request. */
export const APPROVAL_WINDOW_MS = 2 * 60 * 1000;
