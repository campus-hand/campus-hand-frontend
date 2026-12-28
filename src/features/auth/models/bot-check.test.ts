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
    /** Cloudflare says the token it gave has run out. */
    expire: () => options?.['expired-callback'](),
  };
  return api;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('noBotCheck', () => {
  it('gives no token and never waits', async () => {
    expect(await noBotCheck.token()).toBeUndefined();
    expect(noBotCheck.required).toBe(false);
    noBotCheck.prepare();
    expect(noBotCheck.isChecking()).toBe(false);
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
      'refresh-expired': 'never',
    });
    // A new widget runs as it is (resetting it first lost the first token);
    // tokens work once, so the second run starts from a reset.
    expect(api.resets).toBe(1);
  });

  it('fetches a token ahead of time and says when it is still checking', async () => {
    const api = fakeTurnstile(['silent']);
    const check = new TurnstileBotCheck('k', () => Promise.resolve(api));
    const changes = vi.fn();
    check.subscribe(changes);
    expect(check.isChecking()).toBe(false);

    check.prepare();
    expect(check.isChecking()).toBe(true);
    check.prepare(); // already on its way: no second run
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(1));

    api.render.mock.calls[0][1].callback('early');
    await vi.waitFor(() => expect(check.isChecking()).toBe(false));
    expect(changes).toHaveBeenCalledTimes(2);

    expect(await check.token()).toBe('early'); // the held token, no new run
    expect(api.execute).toHaveBeenCalledTimes(1);
  });

  it('waits for a token that is still on its way instead of sending without one', async () => {
    const api = fakeTurnstile(['silent']);
    const check = new TurnstileBotCheck('k', () => Promise.resolve(api));
    check.prepare();
    let token: string | undefined | null = null;
    void check.token().then((t) => (token = t));
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalled());
    expect(token).toBeNull();
    api.render.mock.calls[0][1].callback('late');
    await vi.waitFor(() => expect(token).toBe('late'));
  });

  it('resets and tries once more when a run fails', async () => {
    const api = fakeTurnstile(['error', 'second']);
    const check = new TurnstileBotCheck('k', () => Promise.resolve(api));
    expect(await check.token()).toBe('second');
    expect(api.resets).toBe(1);
  });

  it('gives no token when the retry fails too, so the form can say why', async () => {
    const api = fakeTurnstile(['error', 'error']);
    expect(await new TurnstileBotCheck('k', () => Promise.resolve(api)).token()).toBeUndefined();
    expect(api.execute).toHaveBeenCalledTimes(2);
  });

  it('drops a held token that expired and fetches a fresh one', async () => {
    const api = fakeTurnstile(['old', 'fresh']);
    const check = new TurnstileBotCheck('k', () => Promise.resolve(api));
    check.prepare();
    await vi.waitFor(() => expect(check.isChecking()).toBe(false));

    api.expire();
    expect(check.isChecking()).toBe(true);
    expect(await check.token()).toBe('fresh');
    expect(api.resets).toBe(1);
  });

  it('retries a run whose token expired before it reached the form', async () => {
    const api = fakeTurnstile(['silent', 'fresh']);
    const check = new TurnstileBotCheck('k', () => Promise.resolve(api));
    const pending = check.token();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(1));
    api.expire();
    expect(await pending).toBe('fresh');
  });

  it('adds a slot to the page when there is none', async () => {
    const api = fakeTurnstile(['t']);
    await new TurnstileBotCheck('k', () => Promise.resolve(api)).token();
    expect(document.getElementById(TurnstileBotCheck.SLOT_ID)).not.toBeNull();
  });

  it('gives up after a while if Cloudflare never answers (after one retry)', async () => {
    vi.useFakeTimers();
    const api = fakeTurnstile(['silent', 'silent']);
    const pending = new TurnstileBotCheck('k', () => Promise.resolve(api)).token();
    await vi.advanceTimersByTimeAsync(TurnstileBotCheck.TIMEOUT_MS);
    expect(api.execute).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(TurnstileBotCheck.TIMEOUT_MS);
    expect(await pending).toBeUndefined();
  });

  it('tries loading the script again after it failed', async () => {
    const api = fakeTurnstile(['t']);
    const load = vi
      .fn<() => Promise<TurnstileApi>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(api);
    const check = new TurnstileBotCheck('k', load);

    expect(await check.token()).toBeUndefined();
    expect(await check.token()).toBe('t');
    expect(api.resets).toBe(0); // the widget that loaded is new
  });
});
