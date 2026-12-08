import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import { server } from '@/test/msw/server';
import {
  Account,
  ApiAccountSource,
  createAccountSource,
  PreviewAccountSource,
  PreviewSession,
} from './account';
import { EmailNudgeSnooze } from './email-nudge-snooze';
import { PreviewAuthClient } from './preview-auth-client';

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

const API = 'http://api.test';
const me = {
  id: '0b6c1c3e-6c4f-4c1e-9d55-2f9c5d6a1e10',
  name: 'Nakato Sarah',
  email: 'nakato@gmail.com',
  emailVerified: false,
  image: null,
  phoneNumber: '+256772123456',
};

describe('Account', () => {
  it('reads the /me body', () => {
    const account = Account.fromApi(me);
    expect(account).toEqual(
      new Account(me.id, 'Nakato Sarah', 'nakato@gmail.com', false, '+256772123456'),
    );
    expect(account?.needsEmailConfirmation).toBe(true);
  });

  it('does not ask a confirmed email to confirm again', () => {
    expect(Account.fromApi({ ...me, emailVerified: true })?.needsEmailConfirmation).toBe(false);
    expect(new Account('x', '', '', false).needsEmailConfirmation).toBe(false);
  });

  it('ignores anything that is not a /me body', () => {
    expect(Account.fromApi(null)).toBeNull();
    expect(Account.fromApi([me])).toBeNull();
    expect(Account.fromApi({ ...me, emailVerified: 'no' })).toBeNull();
    expect(Account.fromApi({ id: 1, email: 'a@b.c', emailVerified: true })).toBeNull();
    // Extra fields (Pro status later) and missing optional ones are fine.
    expect(Account.fromApi({ id: 'a', email: 'a@b.c', emailVerified: true, plan: 'pro' })).toEqual(
      new Account('a', '', 'a@b.c', true, null),
    );
  });

  it('reads when Pro ends, and whether it still runs', () => {
    const now = new Date('2026-12-08T09:00:00Z');
    const pro = Account.fromApi({ ...me, proUntil: '2026-12-12T09:00:00.000Z' })!;
    expect(pro.proUntil?.toISOString()).toBe('2026-12-12T09:00:00.000Z');
    expect(pro.hasProAt(now)).toBe(true);
    expect(pro.hasProAt(new Date('2026-12-13T00:00:00Z'))).toBe(false);
    expect(Account.fromApi({ ...me, proUntil: null })?.hasProAt(now)).toBe(false);
    expect(Account.fromApi({ ...me, proUntil: 'soon' })?.proUntil).toBeNull();
  });
});

describe('ApiAccountSource', () => {
  const source = new ApiAccountSource(API);

  it('reads GET /me', async () => {
    server.use(http.get(`${API}/me`, () => HttpResponse.json(me)));
    expect((await source.current())?.email).toBe('nakato@gmail.com');
  });

  it('sends the session cookie and never caches', async () => {
    const calls: [string, RequestInit][] = [];
    const spy = new ApiAccountSource(API, async (input, init) => {
      calls.push([input, init]);
      return Response.json(me);
    });
    await spy.current();
    expect(calls[0][0]).toBe(`${API}/me`);
    expect(calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include', cache: 'no-store' });
  });

  it('is signed out on 401, other errors and network failures', async () => {
    server.use(
      http.get(`${API}/me`, () => HttpResponse.json({ code: 'NOT_SIGNED_IN' }, { status: 401 })),
    );
    expect(await source.current()).toBeNull();

    server.use(http.get(`${API}/me`, () => new HttpResponse('oops', { status: 500 })));
    expect(await source.current()).toBeNull();

    server.use(http.get(`${API}/me`, () => HttpResponse.error()));
    expect(await source.current()).toBeNull();

    server.use(http.get(`${API}/me`, () => new HttpResponse('not json', { status: 200 })));
    expect(await source.current()).toBeNull();
  });
});

describe('PreviewSession and PreviewAccountSource', () => {
  it('is signed out until the preview remembers someone', async () => {
    const session = new PreviewSession(new MemoryStorage());
    const source = new PreviewAccountSource(session);
    expect(await source.current()).toBeNull();

    session.save({ email: 'a@gmail.com', emailVerified: false, phone: '+256772123456' });
    const account = await source.current();
    expect(account?.email).toBe('a@gmail.com');
    expect(account?.phoneNumber).toBe('+256772123456');
    expect(account?.needsEmailConfirmation).toBe(true);
  });

  it('shrugs off broken or blocked storage', () => {
    const storage = new MemoryStorage();
    storage.setItem(PreviewSession.KEY, '{nope');
    expect(new PreviewSession(storage).read()).toBeNull();
    storage.setItem(PreviewSession.KEY, JSON.stringify({ email: 'a@gmail.com' }));
    expect(new PreviewSession(storage).read()).toBeNull();

    const session = new PreviewSession(blocked);
    expect(() => session.save({ email: 'a@gmail.com', emailVerified: true })).not.toThrow();
    expect(session.read()).toBeNull();
    expect(new PreviewSession(null).read()).toBeNull();
  });

  it('uses sessionStorage in the browser', () => {
    PreviewSession.forBrowser().save({ email: 'b@gmail.com', emailVerified: true });
    expect(window.sessionStorage.getItem(PreviewSession.KEY)).toContain('b@gmail.com');
    window.sessionStorage.removeItem(PreviewSession.KEY);
  });
});

describe('PreviewAuthClient with a session', () => {
  it('remembers an SMS confirm as phone-only, then the email once confirmed', async () => {
    const session = new PreviewSession(new MemoryStorage());
    const client = new PreviewAuthClient(0, undefined, session);
    const email = 'nakato@gmail.com';

    await client.verifyContact({ channel: 'sms', email, phone: '+256772123456', code: '000000' });
    expect(session.read()).toBeNull();

    await client.verifyContact({ channel: 'sms', email, phone: '+256772123456', code: '123456' });
    expect(session.read()).toEqual({ email, emailVerified: false, phone: '+256772123456' });

    await client.verifyContact({ channel: 'email', email, code: '123456' });
    expect(session.read()).toEqual({ email, emailVerified: true, phone: '+256772123456' });
  });

  it('swaps an unconfirmed email like the API, and refuses a confirmed one or no session', async () => {
    const session = new PreviewSession(new MemoryStorage());
    const client = new PreviewAuthClient(0, undefined, session);
    expect(await client.changeEmail({ newEmail: 'b@gmail.com' })).toEqual({
      ok: false,
      error: 'signed_out',
    });

    session.save({ email: 'a@gmal.com', emailVerified: false, phone: '+256772123456' });
    expect((await client.changeEmail({ newEmail: 'a@gmail.com' })).ok).toBe(true);
    expect(session.read()).toEqual({
      email: 'a@gmail.com',
      emailVerified: false,
      phone: '+256772123456',
    });

    session.save({ email: 'a@gmail.com', emailVerified: true });
    expect(await client.changeEmail({ newEmail: 'c@gmail.com' })).toEqual({
      ok: false,
      error: 'email_confirmed',
    });
    // Without a session store (unit tests of the screens) it just says yes.
    expect((await new PreviewAuthClient(0).changeEmail({ newEmail: 'd@gmail.com' })).ok).toBe(true);
  });

  it('starts fresh for a different email', async () => {
    const session = new PreviewSession(new MemoryStorage());
    session.save({ email: 'old@gmail.com', emailVerified: true, phone: '+256772123456' });
    const client = new PreviewAuthClient(0, undefined, session);
    await client.verifyContact({ channel: 'email', email: 'new@gmail.com', code: '123456' });
    expect(session.read()).toEqual({ email: 'new@gmail.com', emailVerified: true });
  });
});

describe('createAccountSource', () => {
  it('uses the API in production or API mode, the preview elsewhere', () => {
    expect(createAccountSource({ appEnv: 'production' })).toBeInstanceOf(ApiAccountSource);
    expect(createAccountSource({ mode: 'api', apiUrl: API })).toBeInstanceOf(ApiAccountSource);
    expect(createAccountSource({ appEnv: 'staging' })).toBeInstanceOf(PreviewAccountSource);
  });
});

describe('EmailNudgeSnooze', () => {
  it('hides the nudge for the email that said "Not now" only', () => {
    const snooze = new EmailNudgeSnooze(new MemoryStorage());
    expect(snooze.isSnoozed('a@gmail.com')).toBe(false);
    snooze.snooze('A@gmail.com');
    expect(snooze.isSnoozed('a@gmail.com')).toBe(true);
    expect(snooze.isSnoozed('b@gmail.com')).toBe(false);
  });

  it('never throws on blocked storage', () => {
    const snooze = new EmailNudgeSnooze(blocked);
    expect(() => snooze.snooze('a@gmail.com')).not.toThrow();
    expect(snooze.isSnoozed('a@gmail.com')).toBe(false);
    expect(EmailNudgeSnooze.forBrowser().isSnoozed('a@gmail.com')).toBe(false);
  });
});
