import type { CheckoutMethod, MobileNumber } from './payment';
import { type Plan, type PlanCatalog } from './plan';

/** What the student chose before going to the payment partner's page. */
export interface CheckoutRequest {
  readonly plan: Plan;
  readonly method: CheckoutMethod;
  /** Mobile Money: passed on so the partner's page is filled in. */
  readonly phone?: MobileNumber | null;
  /** Card, on plans that can renew: charge the card again each period. */
  readonly autoRenew?: boolean;
}

/** Why a checkout could not start. */
export type CheckoutError =
  /** Not signed in (the session ended): log in, then pay. */
  | 'signed_out'
  /** Payments are not switched on yet. */
  | 'unavailable'
  /** The payment partner did not answer: try again in a minute. */
  | 'partner_down'
  /** The API said no to what was sent (unknown plan, bad number). */
  | 'rejected'
  /** A card already renews Pro; one series per student (pay once instead). */
  | 'already_renewing'
  /** No answer at all (offline). */
  | 'network';

export type CheckoutStart =
  | { readonly ok: true; readonly redirectUrl: string }
  | { readonly ok: false; readonly error: CheckoutError };

/**
 * Where a payment stands, as the API says. `unknown` covers any status this
 * build doesn't know yet, so a new one on the API never breaks the page.
 */
export type PaymentState =
  'pending' | 'paid' | 'failed' | 'expired' | 'reversed' | 'refunded' | 'needs_review' | 'unknown';

const KNOWN_STATES: readonly PaymentState[] = [
  'pending',
  'paid',
  'failed',
  'expired',
  'reversed',
  'refunded',
  'needs_review',
];

/** One payment, as GET /billing/payments/:id describes it. */
export class PaymentRecord {
  constructor(
    readonly id: string,
    readonly state: PaymentState,
    readonly amountUgx: number,
    /** The API's plan code ("pro-month"). */
    readonly planCode: string,
    readonly planName: string,
    /** When the student's Pro ends now (null: no Pro). */
    readonly proUntil: Date | null,
  ) {}

  /** Reads a payment body; null when it isn't one. */
  static fromApi(data: unknown): PaymentRecord | null {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const body = data as Record<string, unknown>;
    const plan = (body.plan ?? {}) as Record<string, unknown>;
    if (typeof body.id !== 'string' || typeof body.status !== 'string') return null;
    const state = KNOWN_STATES.find((s) => s === body.status) ?? 'unknown';
    const until = typeof body.proUntil === 'string' ? new Date(body.proUntil) : null;
    return new PaymentRecord(
      body.id,
      state,
      typeof body.amountUgx === 'number' ? body.amountUgx : 0,
      typeof plan.code === 'string' ? plan.code : '',
      typeof plan.name === 'string' ? plan.name : '',
      until && !Number.isNaN(until.getTime()) ? until : null,
    );
  }

  /** Still waiting for the partner to confirm it. */
  get pending(): boolean {
    return this.state === 'pending';
  }
}

export type PaymentLookup =
  | { readonly ok: true; readonly payment: PaymentRecord }
  | { readonly ok: false; readonly error: 'signed_out' | 'not_found' | 'network' };

/**
 * Buying Pro through the payment partner's own page (Pesapal), which takes
 * the Mobile Money PIN, card or bank details: none of them pass through
 * Campus Hand. After paying, the partner sends the student back to the
 * confirming page, which asks our API until the payment is confirmed.
 */
export interface CheckoutSource {
  /** "preview" clicks through without charging anyone; "api" is real. */
  readonly mode: 'api' | 'preview';
  start(request: CheckoutRequest): Promise<CheckoutStart>;
  payment(id: string): Promise<PaymentLookup>;
}

/** What the confirming page says, from where the payment stands. */
export type ConfirmingView =
  | { readonly kind: 'checking' }
  | { readonly kind: 'paid'; readonly proUntil: Date | null; readonly planName: string }
  | { readonly kind: 'not_paid'; readonly planId: string | null }
  | { readonly kind: 'returned'; readonly refunded: boolean }
  | { readonly kind: 'review' }
  | { readonly kind: 'slow' }
  | { readonly kind: 'signed_out' }
  | { readonly kind: 'not_found' };

/**
 * Turns a payment lookup into what the confirming page shows. A lookup that
 * fails for want of a network keeps checking; after `giveUpMs` of waiting
 * the page says it is slow and offers to check again.
 */
export class ConfirmingOutcome {
  constructor(private readonly catalog: PlanCatalog) {}

  of(lookup: PaymentLookup | null, waitedMs: number, giveUpMs: number): ConfirmingView {
    if (lookup && !lookup.ok) {
      if (lookup.error === 'signed_out') return { kind: 'signed_out' };
      if (lookup.error === 'not_found') return { kind: 'not_found' };
    }
    const payment = lookup?.ok ? lookup.payment : null;
    if (!payment || payment.pending) {
      return waitedMs >= giveUpMs ? { kind: 'slow' } : { kind: 'checking' };
    }
    switch (payment.state) {
      case 'paid':
        return {
          kind: 'paid',
          proUntil: payment.proUntil,
          planName: this.catalog.fromApiCode(payment.planCode)?.title ?? payment.planName,
        };
      case 'failed':
      case 'expired':
        return { kind: 'not_paid', planId: this.catalog.fromApiCode(payment.planCode)?.id ?? null };
      case 'reversed':
      case 'refunded':
        return { kind: 'returned', refunded: payment.state === 'refunded' };
      default:
        return { kind: 'review' };
    }
  }

  /** True once the page has a final answer and can stop asking. */
  static settled(view: ConfirmingView): boolean {
    return view.kind !== 'checking' && view.kind !== 'slow';
  }
}
