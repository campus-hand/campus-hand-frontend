import { describe, expect, it, vi } from 'vitest';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import {
  ApiAutoRenewSource,
  createAutoRenewSource,
  PreviewAutoRenewSource,
  RenewingPlan,
} from './auto-renew';
import { PlanCatalog } from './plan';
import { PreviewCheckoutSource } from './preview-checkout-source';

const API = 'https://api.example';
const catalog = new PlanCatalog();

class MemoryStorage implements PreferenceStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

const blocked: PreferenceStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const item = {
  id: '6f1c3a4e-2b7d-4c1e-9a55-0d8e3b2f7a10',
  plan: { code: 'pro-month', name: 'Pro, 1 month' },
  startedAt: '2026-12-01T09:00:00.000Z',
};

describe('RenewingPlan', () => {
  it('reads a renewing card series and names its plan', () => {
    const plan = RenewingPlan.fromApi(item)!;
    expect(plan.startedAt.toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(plan.title(catalog)).toBe('Pro, 1 month');
    const other = RenewingPlan.fromApi({ id: 'x', plan: { code: 'gift', name: 'Gift' } })!;
    expect(other.title(catalog)).toBe('Gift');
    expect(other.startedAt.getTime()).toBe(0);
    expect(RenewingPlan.fromApi({ id: 'y' })!.title(catalog)).toBe('Pro');
    expect(RenewingPlan.fromApi(null)).toBeNull();
    expect(RenewingPlan.fromApi([item])).toBeNull();
    expect(RenewingPlan.fromApi({ id: 3 })).toBeNull();
  });
});

describe('ApiAutoRenewSource', () => {
  it('reads what renews, with the session cookie', async () => {
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      json(200, { renewing: true, items: [item, { nope: 1 }] }),
    );
    const result = await new ApiAutoRenewSource(API, fetcher).renewing();
    expect(result.ok && result.renewing.map((r) => r.planCode)).toEqual(['pro-month']);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(`${API}/billing/auto-renew`);
    expect(init).toMatchObject({ method: 'GET', credentials: 'include', cache: 'no-store' });
  });

  it('turns renewal off', async () => {
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      json(200, { stopped: 1 }),
    );
    expect(await new ApiAutoRenewSource(API, fetcher).stop()).toEqual({ ok: true, stopped: 1 });
    expect(fetcher.mock.calls[0][0]).toBe(`${API}/billing/auto-renew/stop`);
    expect(fetcher.mock.calls[0][1].method).toBe('POST');
  });

  it('says when signed out or when the answer is not usable', async () => {
    const source = (status: number, body: unknown = {}) =>
      new ApiAutoRenewSource(API, async () => json(status, body));
    expect(await source(401).renewing()).toEqual({ ok: false, error: 'signed_out' });
    expect(await source(401).stop()).toEqual({ ok: false, error: 'signed_out' });
    expect(await source(500).renewing()).toEqual({ ok: false, error: 'network' });
    expect(await source(200, { items: 'no' }).renewing()).toEqual({ ok: false, error: 'network' });
    expect(await source(200, { stopped: 'one' }).stop()).toEqual({ ok: false, error: 'network' });
    const notJson = new ApiAutoRenewSource(API, async () => new Response('oops', { status: 200 }));
    expect(await notJson.stop()).toEqual({ ok: false, error: 'network' });
    const offline = new ApiAutoRenewSource(API, async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await offline.renewing()).toEqual({ ok: false, error: 'network' });
  });
});

describe('PreviewAutoRenewSource', () => {
  it('remembers a preview card payment that asked to renew, until turned off', async () => {
    const storage = new MemoryStorage();
    const renewals = new PreviewAutoRenewSource(storage);
    const checkout = new PreviewCheckoutSource(0, () => 1_000, catalog, renewals);
    await checkout.start({ plan: catalog.find('month'), method: 'card', autoRenew: true });
    await checkout.start({ plan: catalog.find('month'), method: 'card', autoRenew: true });
    await checkout.start({ plan: catalog.find('semester'), method: 'card', autoRenew: true });
    await checkout.start({ plan: catalog.find('week'), method: 'card', autoRenew: false });
    await checkout.start({ plan: catalog.find('week'), method: 'mobile-money' });

    const found = await renewals.renewing();
    expect(found.ok && found.renewing.map((r) => r.title(catalog))).toEqual(['Pro, 1 month']);
    expect(await renewals.stop()).toEqual({ ok: true, stopped: 1 });
    expect(await renewals.renewing()).toEqual({ ok: true, renewing: [] });
  });

  it('shrugs off broken or blocked storage', async () => {
    const broken = new MemoryStorage();
    broken.setItem(PreviewAutoRenewSource.KEY, '{not json');
    expect(await new PreviewAutoRenewSource(broken).renewing()).toEqual({ ok: true, renewing: [] });
    broken.setItem(PreviewAutoRenewSource.KEY, '{"planId":"week"}');
    expect(await new PreviewAutoRenewSource(broken).renewing()).toEqual({ ok: true, renewing: [] });
    const none = new PreviewAutoRenewSource(blocked);
    none.remember(catalog.find('week'), 1);
    expect(await none.stop()).toEqual({ ok: true, stopped: 0 });
    expect(PreviewAutoRenewSource.forBrowser().mode).toBe('preview');
  });
});

describe('createAutoRenewSource', () => {
  it('uses the API in production or API mode, else the preview', () => {
    expect(createAutoRenewSource({ appEnv: 'production' }).mode).toBe('api');
    expect(createAutoRenewSource({ mode: 'api', apiUrl: API }).mode).toBe('api');
    expect(createAutoRenewSource({ appEnv: 'staging' }).mode).toBe('preview');
    expect(createAutoRenewSource().mode).toBe('preview');
  });
});
