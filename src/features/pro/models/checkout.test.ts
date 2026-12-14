import { describe, expect, it, vi } from 'vitest';
import { ApiCheckoutSource } from './api-checkout-source';
import { ConfirmingOutcome, type PaymentLookup, PaymentRecord } from './checkout';
import { createCheckoutSource } from './create-checkout-source';
import { MobileNumber } from './payment';
import { PlanCatalog } from './plan';
import { PreviewCheckoutSource } from './preview-checkout-source';

const catalog = new PlanCatalog();
const API = 'https://api.example';
const ID = '6f1c3a4e-2b7d-4c1e-9a55-0d8e3b2f7a10';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const paymentBody = (status: string, extra: Record<string, unknown> = {}) => ({
  id: ID,
  status,
  method: 'mobile_money',
  amountUgx: 1500,
  plan: { code: 'pro-month', name: 'Pro, 1 month' },
  proUntil: null,
  ...extra,
});

describe('PaymentRecord', () => {
  it('reads a payment from the API', () => {
    const record = PaymentRecord.fromApi(
      paymentBody('paid', { proUntil: '2026-12-12T09:00:00.000Z' }),
    )!;
    expect(record.state).toBe('paid');
    expect(record.planCode).toBe('pro-month');
    expect(record.amountUgx).toBe(1500);
    expect(record.proUntil?.toISOString()).toBe('2026-12-12T09:00:00.000Z');
    expect(record.pending).toBe(false);
  });

  it('accepts statuses this build does not know, and rejects what is not a payment', () => {
    expect(PaymentRecord.fromApi(paymentBody('on_hold'))?.state).toBe('unknown');
    expect(PaymentRecord.fromApi(paymentBody('refunded'))?.state).toBe('refunded');
    const bare = PaymentRecord.fromApi({ id: ID, status: 'pending', proUntil: 'not a date' })!;
    expect([bare.planCode, bare.planName, bare.amountUgx, bare.proUntil]).toEqual([
      '',
      '',
      0,
      null,
    ]);
    expect(PaymentRecord.fromApi(null)).toBeNull();
    expect(PaymentRecord.fromApi([])).toBeNull();
    expect(PaymentRecord.fromApi({ id: 7, status: 'paid' })).toBeNull();
  });
});

describe('ConfirmingOutcome', () => {
  const outcome = new ConfirmingOutcome(catalog);
  const found = (status: string, extra = {}): PaymentLookup => ({
    ok: true,
    payment: PaymentRecord.fromApi(paymentBody(status, extra))!,
  });

  it('keeps checking while pending or offline, then says it is slow', () => {
    expect(outcome.of(null, 0, 1000)).toEqual({ kind: 'checking' });
    expect(outcome.of(found('pending'), 999, 1000)).toEqual({ kind: 'checking' });
    expect(outcome.of({ ok: false, error: 'network' }, 10, 1000)).toEqual({ kind: 'checking' });
    expect(outcome.of(found('pending'), 1000, 1000)).toEqual({ kind: 'slow' });
    expect(ConfirmingOutcome.settled({ kind: 'slow' })).toBe(false);
  });

  it('names the plan and the end date once paid', () => {
    const view = outcome.of(found('paid', { proUntil: '2026-12-12T09:00:00Z' }), 0, 1000);
    expect(view).toEqual({
      kind: 'paid',
      planName: 'Pro, 1 month',
      proUntil: new Date('2026-12-12T09:00:00Z'),
    });
    expect(ConfirmingOutcome.settled(view)).toBe(true);
    const other = outcome.of(found('paid', { plan: { code: 'gift', name: 'Gift' } }), 0, 1000);
    expect(other).toMatchObject({ planName: 'Gift' });
  });

  it('tells failed, returned and odd payments apart', () => {
    expect(outcome.of(found('failed'), 0, 1000)).toEqual({ kind: 'not_paid', planId: 'month' });
    expect(outcome.of(found('expired', { plan: { code: 'x' } }), 0, 1000)).toEqual({
      kind: 'not_paid',
      planId: null,
    });
    expect(outcome.of(found('refunded'), 0, 1000)).toEqual({ kind: 'returned', refunded: true });
    expect(outcome.of(found('reversed'), 0, 1000)).toEqual({ kind: 'returned', refunded: false });
    expect(outcome.of(found('needs_review'), 0, 1000)).toEqual({ kind: 'review' });
    expect(outcome.of(found('something_new'), 0, 1000)).toEqual({ kind: 'review' });
  });

  it('asks to log in, or says the payment is unknown', () => {
    expect(outcome.of({ ok: false, error: 'signed_out' }, 0, 1000)).toEqual({
      kind: 'signed_out',
    });
    expect(outcome.of({ ok: false, error: 'not_found' }, 0, 1000)).toEqual({ kind: 'not_found' });
  });
});

describe('ApiCheckoutSource', () => {
  it('starts a Mobile Money checkout with the session cookie and follows the redirect', async () => {
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      json(201, {
        payment: paymentBody('pending'),
        next: { kind: 'redirect', url: 'https://pay.example/checkout' },
      }),
    );
    const source = new ApiCheckoutSource(API, fetcher);
    const result = await source.start({
      plan: catalog.find('month'),
      method: 'mobile-money',
      phone: MobileNumber.parse('0772 123 456'),
      autoRenew: true,
    });
    expect(result).toEqual({ ok: true, redirectUrl: 'https://pay.example/checkout' });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(`${API}/billing/checkout`);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(init.body as string)).toEqual({
      plan: 'pro-month',
      method: 'mobile_money',
      phoneNumber: '+256772123456',
    });
  });

  it('asks for card renewal only on plans that can renew', async () => {
    const bodies: unknown[] = [];
    const fetcher = async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return json(201, { payment: paymentBody('pending'), next: { kind: 'redirect', url: 'u' } });
    };
    const source = new ApiCheckoutSource(API, fetcher);
    await source.start({ plan: catalog.find('week'), method: 'card', autoRenew: true });
    await source.start({ plan: catalog.find('semester'), method: 'card', autoRenew: true });
    await source.start({ plan: catalog.find('week'), method: 'card', autoRenew: false });
    await source.start({ plan: catalog.find('week'), method: 'bank' });
    expect(bodies).toEqual([
      { plan: 'pro-week', method: 'card', autoRenew: true },
      { plan: 'pro-semester', method: 'card' },
      { plan: 'pro-week', method: 'card' },
      { plan: 'pro-week', method: 'bank' },
    ]);
  });

  it('waits on the confirming page when the API sends a prompt instead', async () => {
    const source = new ApiCheckoutSource(API, async () =>
      json(201, {
        payment: paymentBody('pending'),
        next: { kind: 'prompt_sent', displayName: 'X', expiresAt: '2026-12-08T10:00:00Z' },
      }),
    );
    expect(await source.start({ plan: catalog.find('week'), method: 'mobile-money' })).toEqual({
      ok: true,
      redirectUrl: `/pro/confirming?OrderMerchantReference=${ID}`,
    });
    const odd = new ApiCheckoutSource(API, async () => json(201, { next: {} }));
    expect(await odd.start({ plan: catalog.find('week'), method: 'bank' })).toEqual({
      ok: false,
      error: 'partner_down',
    });
  });

  it('maps checkout failures to what the screen says', async () => {
    const plan = catalog.find('week');
    const answer = async (status: number) =>
      new ApiCheckoutSource(API, async () => json(status, { code: 'X' })).start({
        plan,
        method: 'card',
      });
    expect(await answer(401)).toEqual({ ok: false, error: 'signed_out' });
    expect(await answer(503)).toEqual({ ok: false, error: 'unavailable' });
    expect(await answer(502)).toEqual({ ok: false, error: 'partner_down' });
    expect(await answer(500)).toEqual({ ok: false, error: 'partner_down' });
    expect(await answer(404)).toEqual({ ok: false, error: 'rejected' });
    expect(await answer(400)).toEqual({ ok: false, error: 'rejected' });
    expect(await answer(409)).toEqual({ ok: false, error: 'already_renewing' });
    const offline = new ApiCheckoutSource(API, async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await offline.start({ plan, method: 'card' })).toEqual({ ok: false, error: 'network' });
  });

  it('looks a payment up, and says when it cannot', async () => {
    const fetcher = vi.fn(async () => json(200, paymentBody('paid')));
    const source = new ApiCheckoutSource(API, fetcher);
    const found = await source.payment(ID);
    expect(found.ok && found.payment.state).toBe('paid');
    expect(fetcher).toHaveBeenCalledWith(
      `${API}/billing/payments/${ID}`,
      expect.objectContaining({ credentials: 'include', cache: 'no-store' }),
    );

    const answer = async (status: number, body: unknown = {}) =>
      new ApiCheckoutSource(API, async () => json(status, body)).payment(ID);
    expect(await answer(401)).toEqual({ ok: false, error: 'signed_out' });
    expect(await answer(404)).toEqual({ ok: false, error: 'not_found' });
    expect(await answer(400)).toEqual({ ok: false, error: 'not_found' });
    expect(await answer(500)).toEqual({ ok: false, error: 'network' });
    expect(await answer(200, { nope: true })).toEqual({ ok: false, error: 'network' });
    const offline = new ApiCheckoutSource(API, async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await offline.payment(ID)).toEqual({ ok: false, error: 'network' });
  });
});

describe('PreviewCheckoutSource', () => {
  it('goes straight to the confirming page and confirms after a while', async () => {
    let now = 1_000_000;
    const source = new PreviewCheckoutSource(4_000, () => now);
    const started = await source.start({ plan: catalog.find('week'), method: 'mobile-money' });
    expect(started).toEqual({
      ok: true,
      redirectUrl: '/pro/confirming?OrderMerchantReference=preview-week-1000000',
    });
    const pending = await source.payment('preview-week-1000000');
    expect(pending.ok && pending.payment.state).toBe('pending');
    now += 4_000;
    const paid = await source.payment('preview-week-1000000');
    expect(paid.ok && paid.payment.state).toBe('paid');
    expect(paid.ok && paid.payment.proUntil?.getTime()).toBe(1_000_000 + 7 * 86_400_000);
    expect(await source.payment(ID)).toEqual({ ok: false, error: 'not_found' });
  });
});

describe('createCheckoutSource', () => {
  it('pays through the API in production or API mode, else the preview', () => {
    expect(createCheckoutSource({ appEnv: 'production' }).mode).toBe('api');
    expect(createCheckoutSource({ mode: 'api', apiUrl: API }).mode).toBe('api');
    expect(createCheckoutSource({ appEnv: 'staging' }).mode).toBe('preview');
    expect(createCheckoutSource().mode).toBe('preview');
  });
});
