import { SiteRoutes } from '@/lib/routes';
import {
  type CheckoutError,
  type CheckoutRequest,
  type CheckoutSource,
  type CheckoutStart,
  type PaymentLookup,
  PaymentRecord,
} from './checkout';
import type { CheckoutMethod } from './payment';

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

const API_METHOD: Record<CheckoutMethod, string> = {
  'mobile-money': 'mobile_money',
  card: 'card',
  bank: 'bank',
};

/** Status codes from POST /billing/checkout, as the screens show them. */
function checkoutError(status: number): CheckoutError {
  if (status === 401) return 'signed_out';
  if (status === 503) return 'unavailable';
  if (status === 502 || status === 504) return 'partner_down';
  if (status === 400 || status === 404) return 'rejected';
  if (status === 409) return 'already_renewing';
  return 'partner_down';
}

/**
 * The Campus Hand API's billing routes (campus-hand-backend
 * src/billing/billing.controller.ts), with the session cookie. Pro only
 * starts once the API has confirmed the payment with the partner.
 */
export class ApiCheckoutSource implements CheckoutSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async start(request: CheckoutRequest): Promise<CheckoutStart> {
    const body: Record<string, unknown> = {
      plan: request.plan.apiCode,
      method: API_METHOD[request.method],
    };
    if (request.method === 'mobile-money' && request.phone) {
      body.phoneNumber = request.phone.international;
    }
    // Only asked for when the plan can renew; the API refuses it otherwise.
    if (request.method === 'card' && request.autoRenew && request.plan.cardRenews) {
      body.autoRenew = true;
    }

    let response: Response;
    try {
      response = await this.fetcher(`${this.apiUrl}/billing/checkout`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      return { ok: false, error: 'network' };
    }
    if (!response.ok) return { ok: false, error: checkoutError(response.status) };

    const data = (await response.json().catch(() => null)) as {
      payment?: { id?: unknown };
      next?: { kind?: unknown; url?: unknown };
    } | null;
    if (data?.next?.kind === 'redirect' && typeof data.next.url === 'string') {
      return { ok: true, redirectUrl: data.next.url };
    }
    // Any other next step (a prompt sent to the phone): wait on the confirming page.
    if (typeof data?.payment?.id === 'string') {
      return { ok: true, redirectUrl: SiteRoutes.proConfirmingFor(data.payment.id) };
    }
    return { ok: false, error: 'partner_down' };
  }

  async payment(id: string): Promise<PaymentLookup> {
    try {
      const response = await this.fetcher(
        `${this.apiUrl}/billing/payments/${encodeURIComponent(id)}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { accept: 'application/json' },
        },
      );
      if (response.status === 401) return { ok: false, error: 'signed_out' };
      // 400: not a payment id at all.
      if (response.status === 404 || response.status === 400) {
        return { ok: false, error: 'not_found' };
      }
      if (!response.ok) return { ok: false, error: 'network' };
      const payment = PaymentRecord.fromApi(await response.json());
      return payment ? { ok: true, payment } : { ok: false, error: 'network' };
    } catch {
      return { ok: false, error: 'network' };
    }
  }
}
