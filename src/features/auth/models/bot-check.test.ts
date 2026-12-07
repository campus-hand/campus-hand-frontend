import { afterEach, describe, expect, it, vi } from 'vitest';
import { noBotCheck, TurnstileBotCheck, type TurnstileApi } from './bot-check';

type Options = Parameters<TurnstileApi['render']>[1];

/** A stand-in for Cloudflare's script: execute() answers with the next result. */
function fakeTurnstile(results: (string | 'error' | 'silent')[]) {
  let options: Options | undefined;
  const api = {
    rendered: [] as HTMLElement[],
    resets: 0,
    render: vi.fn((el: HTMLElement, o: Options) => {
      api.rendered.push(el);
      options = o;
      return 'widget-1';
    }),
    execute: vi.fn(() => {
      const next = results.shift();
      if (next === 'error') options?.['error-callback']();
      else if (next && next !== 'silent') options?.callback(next);
    }),
    reset: vi.fn(() => {
      api.resets += 1;
    }),
  };
  return api;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('noBotCheck', () => {
  it('gives no token', async () => {
    expect(await noBotCheck.token()).toBeUndefined();
  });
});

describe('TurnstileBotCheck', () => {
  it('renders once, in the page slot, and gets a fresh token per request', async () => {
    document.body.innerHTML = `<div id="${TurnstileBotCheck.SLOT_ID}"></div>`;
    const api = fakeTurnstile(['token-a', 'token-b']);
    const load = vi.fn(() => Promise.resolve(api));
    const check = new TurnstileBotCheck('site-key', load);

    expect(await check.token()).toBe('token-a');
    expect(await check.token()).toBe('token-b');

    expect(load).toHaveBeenCalledTimes(1);
    expect(api.render).toHaveBeenCalledTimes(1);
    expect(api.rendered[0].id).toBe(TurnstileBotCheck.SLOT_ID);
    expect(api.render.mock.calls[0][1]).toMatchObject({
      sitekey: 'site-key',
      execution: 'execute',
      appearance: 'interaction-only',
    });
    expect(api.resets).toBe(2); // tokens work once
  });

  it('adds a slot to the page when there is none', async () => {
    const api = fakeTurnstile(['t']);
    await new TurnstileBotCheck('k', () => Promise.resolve(api)).token();
    expect(document.getElementById(TurnstileBotCheck.SLOT_ID)).not.toBeNull();
  });

  it('gives no token when the check fails, so the API can say why', async () => {
    const api = fakeTurnstile(['error']);
    expect(await new TurnstileBotCheck('k', () => Promise.resolve(api)).token()).toBeUndefined();
  });

  it('gives up after a while if Cloudflare never answers', async () => {
    vi.useFakeTimers();
    const api = fakeTurnstile(['silent']);
    const pending = new TurnstileBotCheck('k', () => Promise.resolve(api)).token();
    await vi.advanceTimersByTimeAsync(TurnstileBotCheck.TIMEOUT_MS);
    expect(await pending).toBeUndefined();
  });

  it('tries loading the script again after it failed', async () => {
    const api = fakeTurnstile(['t']);
    const load = vi
      .fn<() => Promise<TurnstileApi>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(api);
    const check = new TurnstileBotCheck('k', load);

    expect(await check.token()).toBeUndefined();
    expect(await check.token()).toBe('t');
  });
});
