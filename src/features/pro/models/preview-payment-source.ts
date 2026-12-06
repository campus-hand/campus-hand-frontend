import {
  APPROVAL_WINDOW_MS,
  type PaymentRequest,
  type PaymentSource,
  type PaymentStatus,
  paymentReference,
} from './payment';

/**
 * Payments are not live yet: nothing here leaves the browser, and no phone
 * number, tag or card detail is sent anywhere. A request "approves" itself
 * after `approveAfterMs` so the screens can be clicked through.
 * TODO(backend): payments module (Pesapal) behind this interface.
 */
export class PreviewPaymentSource implements PaymentSource {
  private readonly started = new Map<string, number>();
  private count = 0;

  constructor(
    private readonly approveAfterMs = 6_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private request(): PaymentRequest {
    const id = `preview-${++this.count}`;
    const at = this.now();
    this.started.set(id, at);
    return { id, expiresAtMs: at + APPROVAL_WINDOW_MS };
  }

  async requestMobileMoney(): Promise<PaymentRequest> {
    return this.request();
  }

  async requestChipper(): Promise<PaymentRequest> {
    return this.request();
  }

  async status(requestId: string): Promise<PaymentStatus> {
    const at = this.started.get(requestId);
    if (at === undefined) return 'failed';
    const waited = this.now() - at;
    if (waited >= APPROVAL_WINDOW_MS) return 'expired';
    return waited >= this.approveAfterMs ? 'paid' : 'pending';
  }

  async startCard(): Promise<{ redirectUrl: string | null }> {
    return { redirectUrl: null };
  }

  async bankReference(): Promise<string> {
    return paymentReference();
  }

  async confirmBankTransfer(): Promise<void> {}
}
