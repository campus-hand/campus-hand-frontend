import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '@/test/msw/server';
import { ApiAuthClient } from './api-auth-client';
import { type BotCheck, noBotCheck } from './bot-check';

const API = 'http://api.test';
const auth = (path: string) => `${API}/api/auth${path}`;
const client = new ApiAuthClient(API, 'https://staging.campushand.com');
const email = { kind: 'email' as const, value: 'nakato@gmail.com' };
const phone = { kind: 'phone' as const, value: '+256772123456' };

/** Records the JSON body of each matching request. */
function capture(path: string, response: () => Response = () => HttpResponse.json({})) {
  const bodies: unknown[] = [];
  server.use(
    http.post(auth(path), async ({ request }) => {
      bodies.push(await request.json());
      return response();
    }),
  );
  return bodies;
}

describe('ApiAuthClient', () => {
  it('signs up with email + password and an optional phone', async () => {
    const bodies = capture('/sign-up/email');
    const result = await client.signUp({
      name: 'Nakato Sarah',
      email: 'nakato@gmail.com',
      password: 'mango tea at 4pm',
      phone: '+256772123456',
    });
    expect(result).toEqual({ ok: true, value: undefined });
    expect(bodies[0]).toEqual({
      name: 'Nakato Sarah',
      email: 'nakato@gmail.com',
      password: 'mango tea at 4pm',
      phoneNumber: '+256772123456',
    });
  });

  it('maps server error codes to screen errors', async () => {
    const cases: [string, string][] = [
      ['INVALID_PHONE_NUMBER', 'invalid_phone'],
      ['OTP_NOT_FOUND', 'expired_code'],
      ['MISSING_RESPONSE', 'bot_check'],
      ['VERIFICATION_FAILED', 'bot_check'],
      ['PASSWORD_TOO_SHORT', 'weak_password'],
    ];
    for (const [code, error] of cases) {
      capture('/sign-up/email', () => HttpResponse.json({ code }, { status: 400 }));
      expect(await client.signUp({ name: 'N', email: 'a@b.co', password: 'x' })).toEqual({
        ok: false,
        error,
      });
    }
  });

  it('reads X-Retry-After on 429 and falls back on unknown errors', async () => {
    capture(
      '/email-otp/verify-email',
      () => new HttpResponse(null, { status: 429, headers: { 'x-retry-after': '120' } }),
    );
    expect(
      await client.verifyContact({ channel: 'email', email: 'a@b.co', code: '123456' }),
    ).toEqual({ ok: false, error: 'too_many_attempts', retryAfterSeconds: 120 });

    capture('/phone-number/verify', () => HttpResponse.text('boom', { status: 500 }));
    expect(
      await client.verifyContact({
        channel: 'sms',
        email: 'a@b.co',
        phone: '+256772123456',
        code: '1',
      }),
    ).toEqual({ ok: false, error: 'unknown' });

    capture('/device/take-over', () => new HttpResponse(null, { status: 404 }));
    expect(await client.takeOverDevice({ code: '123456' })).toEqual({
      ok: false,
      error: 'not_available',
    });
  });

  it('sends codes by email or SMS', async () => {
    const emailBodies = capture('/email-otp/send-verification-otp');
    const smsBodies = capture('/phone-number/send-otp');
    await client.sendVerificationCode({ channel: 'email', email: 'a@b.co' });
    await client.sendVerificationCode({ channel: 'sms', email: 'a@b.co', phone: '+256772123456' });
    expect(emailBodies[0]).toEqual({ email: 'a@b.co', type: 'email-verification' });
    // The API only texts the phone typed in this sign-up, so it needs the email too.
    expect(smsBodies[0]).toEqual({ phoneNumber: '+256772123456', email: 'a@b.co' });
  });

  it('logs in by email or phone', async () => {
    const emailBodies = capture('/sign-in/email');
    const phoneBodies = capture('/sign-in/phone-number');
    expect(await client.logIn({ identifier: email, password: 'pw', remember: true })).toEqual({
      ok: true,
      value: { status: 'signed_in' },
    });
    await client.logIn({ identifier: phone, password: 'pw', remember: false });
    expect(emailBodies[0]).toEqual({ email: 'nakato@gmail.com', password: 'pw', rememberMe: true });
    expect(phoneBodies[0]).toEqual({
      phoneNumber: '+256772123456',
      password: 'pw',
      rememberMe: false,
    });
  });

  it('turns "email not verified" and "other device" answers into next steps', async () => {
    capture('/sign-in/email', () =>
      HttpResponse.json({ code: 'EMAIL_NOT_VERIFIED' }, { status: 403 }),
    );
    expect(await client.logIn({ identifier: email, password: 'pw', remember: true })).toEqual({
      ok: true,
      value: { status: 'verify_email', email: 'nakato@gmail.com' },
    });

    const device = { name: 'Tecno Spark 20, Chrome', lastActiveAt: '2026-11-10T10:00:00Z' };
    capture('/sign-in/email', () =>
      HttpResponse.json(
        { code: 'OTHER_DEVICE_ACTIVE', device, sentTo: 'email', maskedEmail: 'n•••@gmail.com' },
        { status: 403 },
      ),
    );
    expect(await client.logIn({ identifier: email, password: 'pw', remember: true })).toEqual({
      ok: true,
      value: { status: 'other_device', device, channel: 'email', maskedContact: 'n•••@gmail.com' },
    });

    capture('/sign-in/phone-number', () =>
      HttpResponse.json(
        { code: 'OTHER_DEVICE_ACTIVE', device, sentTo: 'sms', maskedPhone: '+256 7•• ••• 456' },
        { status: 403 },
      ),
    );
    expect(await client.logIn({ identifier: phone, password: 'pw', remember: true })).toEqual({
      ok: true,
      value: {
        status: 'other_device',
        device,
        channel: 'sms',
        maskedContact: '+256 7•• ••• 456',
      },
    });

    capture('/sign-in/email', () =>
      HttpResponse.json({ code: 'INVALID_EMAIL_OR_PASSWORD' }, { status: 401 }),
    );
    expect(await client.logIn({ identifier: email, password: 'pw', remember: true })).toEqual({
      ok: false,
      error: 'invalid_credentials',
    });
  });

  it('requests and completes password resets by email or phone', async () => {
    const forgotEmail = capture('/forget-password/email-otp');
    const forgotPhone = capture('/phone-number/request-password-reset');
    const resetEmail = capture('/email-otp/reset-password');
    const resetPhone = capture('/phone-number/reset-password');
    await client.requestPasswordReset({ identifier: email });
    await client.requestPasswordReset({ identifier: phone });
    await client.resetPassword({ identifier: email, code: '519384', password: 'new pass phrase' });
    await client.resetPassword({ identifier: phone, code: '519384', password: 'new pass phrase' });
    expect(forgotEmail[0]).toEqual({ email: 'nakato@gmail.com' });
    expect(forgotPhone[0]).toEqual({ phoneNumber: '+256772123456' });
    expect(resetEmail[0]).toEqual({
      email: 'nakato@gmail.com',
      otp: '519384',
      password: 'new pass phrase',
    });
    expect(resetPhone[0]).toEqual({
      phoneNumber: '+256772123456',
      otp: '519384',
      newPassword: 'new pass phrase',
    });
  });

  it('asks for the Google sign-in URL with a full callback address', async () => {
    const bodies = capture('/sign-in/social', () =>
      HttpResponse.json({ url: 'https://accounts.google.com/o/oauth2' }),
    );
    expect(await client.googleSignInUrl('/notes/x')).toEqual({
      ok: true,
      value: 'https://accounts.google.com/o/oauth2',
    });
    expect(bodies[0]).toMatchObject({
      provider: 'google',
      callbackURL: 'https://staging.campushand.com/notes/x',
    });

    capture('/sign-in/social', () => HttpResponse.json({}));
    expect(await client.googleSignInUrl('/')).toEqual({ ok: false, error: 'unknown' });
  });

  it('confirms by SMS with the sign-up email (the API only texts that sign-up phone)', async () => {
    const bodies = capture('/phone-number/verify');
    await client.verifyContact({
      channel: 'sms',
      email: 'a@b.co',
      phone: '+256772123456',
      code: '519384',
    });
    expect(bodies[0]).toEqual({ phoneNumber: '+256772123456', code: '519384', email: 'a@b.co' });
  });

  it('sends a fresh bot-check token only on the routes the API checks', async () => {
    const headers: Record<string, string | null> = {};
    for (const path of ['/sign-up/email', '/sign-in/email', '/email-otp/verify-email']) {
      server.use(
        http.post(auth(path), ({ request }) => {
          headers[path] = request.headers.get('x-captcha-response');
          return HttpResponse.json({});
        }),
      );
    }
    let n = 0;
    const checked = new ApiAuthClient(API, 'https://x', undefined, {
      ...noBotCheck,
      token: () => Promise.resolve(`token-${++n}`),
    });
    await checked.signUp({ name: 'N', email: 'a@b.co', password: 'x' });
    await checked.logIn({ identifier: email, password: 'pw', remember: true });
    await checked.verifyContact({ channel: 'email', email: 'a@b.co', code: '123456' });
    expect(headers).toEqual({
      '/sign-up/email': 'token-1',
      '/sign-in/email': 'token-2',
      '/email-otp/verify-email': null,
    });
  });

  /** A real bot check (tokens required) that hands out the given tokens in turn. */
  function requiredCheck(tokens: (string | undefined)[]): BotCheck {
    return { ...noBotCheck, required: true, token: () => Promise.resolve(tokens.shift()) };
  }

  it('never sends a bot-checked request without a token (none came yet)', async () => {
    let requests = 0;
    server.use(
      http.post(auth('/sign-up/email'), () => {
        requests += 1;
        return HttpResponse.json({});
      }),
    );
    const checked = new ApiAuthClient(API, 'https://x', undefined, requiredCheck([undefined]));
    expect(await checked.signUp({ name: 'N', email: 'a@b.co', password: 'x' })).toEqual({
      ok: false,
      error: 'bot_check',
    });
    expect(requests).toBe(0);
  });

  it('gets a fresh token and tries once more when the API turns the token down', async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.post(auth('/sign-in/email'), ({ request }) => {
        seen.push(request.headers.get('x-captcha-response'));
        return seen.length === 1
          ? HttpResponse.json({ code: 'VERIFICATION_FAILED' }, { status: 403 })
          : HttpResponse.json({});
      }),
    );
    const checked = new ApiAuthClient(API, 'https://x', undefined, requiredCheck(['used', 'new']));
    const result = await checked.logIn({ identifier: email, password: 'pw', remember: true });
    expect(result).toEqual({ ok: true, value: { status: 'signed_in' } });
    expect(seen).toEqual(['used', 'new']);
  });

  it('shows the bot-check error when the second try is turned down too', async () => {
    let requests = 0;
    server.use(
      http.post(auth('/email-otp/send-verification-otp'), () => {
        requests += 1;
        return HttpResponse.json({ code: 'MISSING_RESPONSE' }, { status: 400 });
      }),
    );
    const checked = new ApiAuthClient(API, 'https://x', undefined, requiredCheck(['a', 'b', 'c']));
    expect(await checked.sendVerificationCode({ channel: 'email', email: 'a@b.co' })).toEqual({
      ok: false,
      error: 'bot_check',
    });
    expect(requests).toBe(2);
  });

  it('changes an unconfirmed email (bot-checked) and maps its refusals', async () => {
    let token: string | null = null;
    const bodies: unknown[] = [];
    server.use(
      http.post(auth('/change-email'), async ({ request }) => {
        token = request.headers.get('x-captcha-response');
        bodies.push(await request.json());
        return HttpResponse.json({ status: true });
      }),
    );
    const checked = new ApiAuthClient(API, 'https://x', undefined, {
      ...noBotCheck,
      token: () => Promise.resolve('token-1'),
    });
    expect((await checked.changeEmail({ newEmail: 'a@gmail.com' })).ok).toBe(true);
    expect(bodies).toEqual([{ newEmail: 'a@gmail.com' }]);
    expect(token).toBe('token-1');

    server.use(
      http.post(auth('/change-email'), () =>
        HttpResponse.json({ code: 'EMAIL_ALREADY_CONFIRMED' }, { status: 403 }),
      ),
    );
    expect(await client.changeEmail({ newEmail: 'a@gmail.com' })).toEqual({
      ok: false,
      error: 'email_confirmed',
    });

    server.use(
      http.post(auth('/change-email'), () =>
        HttpResponse.json({ code: 'UNAUTHORIZED' }, { status: 401 }),
      ),
    );
    expect(await client.changeEmail({ newEmail: 'a@gmail.com' })).toEqual({
      ok: false,
      error: 'signed_out',
    });
  });

  it('reports a network error when the request cannot be made', async () => {
    const offline = new ApiAuthClient(API, 'https://x', () =>
      Promise.reject(new TypeError('offline')),
    );
    expect(await offline.signUp({ name: 'N', email: 'a@b.co', password: 'x' })).toEqual({
      ok: false,
      error: 'network',
    });
    expect(await offline.logIn({ identifier: email, password: 'pw', remember: true })).toEqual({
      ok: false,
      error: 'network',
    });
  });
});
