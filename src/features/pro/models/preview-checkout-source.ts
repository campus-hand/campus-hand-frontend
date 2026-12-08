import { SiteRoutes } from '@/lib/routes';
import {
  type CheckoutRequest,
  type CheckoutSource,
  type CheckoutStart,
  type PaymentLookup,
  PaymentRecord,
} from './checkout';
import type { PreviewAutoRenewSource } from './auto-renew';
import { PlanCatalog } from './plan';

const DAY_MS = 24 * 60 * 60 * 1000;
const PREVIEW_ID = /^preview-(week|month|semester)-(\d{1,15})$/;

/**
 * Payments are not live in the preview: nothing leaves the browser and no
 * number or card detail is sent anywhere. "Paying" goes straight to the
 * confirming page, which sees the payment confirmed after `confirmAfterMs`,
 * so the screens can be clicked through on staging. The payment id carries
 * the plan and start time, so it survives the page load like the real one.
 */
export class PreviewCheckoutSource implements CheckoutSource {
  readonly mode = 'preview' as const;

  constructor(
    private readonly confirmAfterMs = 4_000,
    private readonly now: () => number = () => Date.now(),
    private readonly catalog = new PlanCatalog(),
    /** Remembers a card that asked to renew, for Settings. */
    private readonly renewals: PreviewAutoRenewSource | null = null,
  ) {}

  async start(request: CheckoutRequest): Promise<CheckoutStart> {
    const startedAt = this.now();
    const id = `preview-${request.plan.id}-${startedAt}`;
    if (request.method === 'card' && request.autoRenew && request.plan.cardRenews) {
      this.renewals?.remember(request.plan, startedAt);
    }
    return { ok: true, redirectUrl: SiteRoutes.proConfirmingFor(id) };
  }

  async payment(id: string): Promise<PaymentLookup> {
    const match = PREVIEW_ID.exec(id);
    if (!match) return { ok: false, error: 'not_found' };
    const plan = this.catalog.find(match[1]);
    const startedAt = Number(match[2]);
    const paid = this.now() - startedAt >= this.confirmAfterMs;
    return {
      ok: true,
      payment: new PaymentRecord(
        id,
        paid ? 'paid' : 'pending',
        plan.priceUgx,
        plan.apiCode,
        plan.title,
        paid ? new Date(startedAt + plan.days * DAY_MS) : null,
      ),
    };
  }
}
