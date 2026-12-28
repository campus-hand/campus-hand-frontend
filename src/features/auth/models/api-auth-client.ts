import {
  type AuthClient,
  type AuthErrorCode,
  type AuthResult,
  fail,
  type LogInOutcome,
  ok,
  type SignUpInput,
  type VerifyInput,
} from './auth-client';
import type { CodeChannel } from './auth-flow-store';
import { type BotCheck, noBotCheck } from './bot-check';
import type { Identifier } from './contact';
import type { DeviceSummary } from './device-session';

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

/** Server error codes (Better Auth style) mapped to what the screens show. */
const ERROR_CODES: Record<string, AuthErrorCode> = {
  INVALID_EMAIL_OR_PASSWORD: 'invalid_credentials',
  INVALID_PHONE_NUMBER_OR_PASSWORD: 'invalid_credentials',
  INVALID_OTP: 'invalid_code',
  OTP_EXPIRED: 'expired_code',
  OTP_NOT_FOUND: 'expired_code',
  TOO_MANY_ATTEMPTS: 'too_many_attempts',
  PASSWORD_TOO_SHORT: 'weak_password',
  INVALID_PHONE_NUMBER: 'invalid_phone',
  MISSING_RESPONSE: 'bot_check',
  VERIFICATION_FAILED: 'bot_check',
  EMAIL_ALREADY_CONFIRMED: 'email_confirmed',
};

/** Routes the API bot-checks (Turnstile); they get a fresh token each time. */
const BOT_CHECKED = new Set([
  '/change-email',
  '/sign-up/email',
  '/sign-in/email',
  '/sign-in/phone-number',
  '/forget-password/email-otp',
  '/email-otp/send-verification-otp',
  '/phone-number/send-otp',
  '/phone-number/request-password-reset',
]);

/** The API turned the bot-check token down: worth one more try with a fresh token. */
const BOT_REFUSALS = new Set(['MISSING_RESPONSE', 'VERIFICATION_FAILED']);

/** A response with its JSON body (null when it has none). */
interface Answer {
  response: Response;
  data: Record<string, unknown> | null;
}

/**
 * Talks to the Campus Hand API's /api/auth routes (Better Auth in NestJS,
 * campus-hand-backend src/auth/create-auth.ts). Campus Hand additions:
 * EMAIL_NOT_VERIFIED and OTHER_DEVICE_ACTIVE on log-in, /device/take-over,
 * and `email` on the SMS routes while finishing sign-up (the API only texts
 * the phone typed in that sign-up form).
 */
export class ApiAuthClient implements AuthClient {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly siteUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
    readonly botCheck: BotCheck = noBotCheck,
  ) {}

  async signUp(input: SignUpInput): Promise<AuthResult> {
    const result = await this.post('/sign-up/email', {
      name: input.name,
      email: input.email,
      password: input.password,
      ...(input.phone ? { phoneNumber: input.phone } : {}),
    });
    return result.ok ? ok() : result;
  }

  async sendVerificationCode(input: {
    channel: CodeChannel;
    email: string;
    phone?: string;
  }): Promise<AuthResult> {
    const result =
      input.channel === 'sms'
        ? await this.post('/phone-number/send-otp', {
            phoneNumber: input.phone,
            email: input.email,
          })
        : await this.post('/email-otp/send-verification-otp', {
            email: input.email,
            type: 'email-verification',
          });
    return result.ok ? ok() : result;
  }

  async verifyContact(input: VerifyInput): Promise<AuthResult> {
    const result =
      input.channel === 'sms'
        ? await this.post('/phone-number/verify', {
            phoneNumber: input.phone,
            code: input.code,
            email: input.email,
          })
        : await this.post('/email-otp/verify-email', { email: input.email, otp: input.code });
    return result.ok ? ok() : result;
  }

  async logIn(input: {
    identifier: Identifier;
    password: string;
    remember: boolean;
  }): Promise<AuthResult<LogInOutcome>> {
    const { identifier, password, remember } = input;
    const path = identifier.kind === 'email' ? '/sign-in/email' : '/sign-in/phone-number';
    const body =
      identifier.kind === 'email'
        ? { email: identifier.value, password, rememberMe: remember }
        : { phoneNumber: identifier.value, password, rememberMe: remember };
    const sent = await this.send(path, body);
    if (!sent.ok) return sent;
    const { response, data } = sent.value;
    if (response.ok) return ok({ status: 'signed_in' });

    const code = ApiAuthClient.code(data);
    if (code === 'EMAIL_NOT_VERIFIED') {
      const email = typeof data?.email === 'string' ? data.email : identifier.value;
      return ok({ status: 'verify_email', email });
    }
    if (code === 'OTHER_DEVICE_ACTIVE' && data?.device) {
      const sms = data.sentTo === 'sms';
      const masked = sms ? data.maskedPhone : data.maskedEmail;
      return ok({
        status: 'other_device',
        device: data.device as DeviceSummary,
        channel: sms ? 'sms' : 'email',
        maskedContact: typeof masked === 'string' ? masked : '',
      });
    }
    return ApiAuthClient.failure(response, data);
  }

  async requestPasswordReset(input: { identifier: Identifier }): Promise<AuthResult> {
    const { identifier } = input;
    const result =
      identifier.kind === 'email'
        ? await this.post('/forget-password/email-otp', { email: identifier.value })
        : await this.post('/phone-number/request-password-reset', {
            phoneNumber: identifier.value,
          });
    return result.ok ? ok() : result;
  }

  async resetPassword(input: {
    identifier: Identifier;
    code: string;
    password: string;
  }): Promise<AuthResult> {
    const { identifier, code, password } = input;
    const result =
      identifier.kind === 'email'
        ? await this.post('/email-otp/reset-password', {
            email: identifier.value,
            otp: code,
            password,
          })
        : await this.post('/phone-number/reset-password', {
            phoneNumber: identifier.value,
            otp: code,
            newPassword: password,
          });
    return result.ok ? ok() : result;
  }

  async takeOverDevice(input: { code: string }): Promise<AuthResult> {
    const result = await this.post('/device/take-over', { otp: input.code });
    return result.ok ? ok() : result;
  }

  async changeEmail(input: { newEmail: string }): Promise<AuthResult> {
    const result = await this.post('/change-email', { newEmail: input.newEmail });
    return result.ok ? ok() : result;
  }

  async googleSignInUrl(returnTo: string): Promise<AuthResult<string>> {
    const result = await this.post('/sign-in/social', {
      provider: 'google',
      callbackURL: new URL(returnTo, this.siteUrl).toString(),
      disableRedirect: true,
    });
    if (!result.ok) return result;
    const url = (result.value as { url?: unknown } | null)?.url;
    return typeof url === 'string' ? ok(url) : fail('unknown');
  }

  /** Maps an error response to a screen error. */
  static failure(response: Response, data: Record<string, unknown> | null): AuthResult<never> {
    // Better Auth's rate limit sends X-Retry-After.
    const retryAfter =
      Number(response.headers.get('x-retry-after') ?? response.headers.get('retry-after')) ||
      undefined;
    const mapped = ERROR_CODES[ApiAuthClient.code(data) ?? ''];
    if (mapped) return fail(mapped, retryAfter);
    if (response.status === 429) return fail('too_many_attempts', retryAfter);
    if (response.status === 401) return fail('signed_out');
    if (response.status === 404) return fail('not_available');
    return fail('unknown');
  }

  private async post(path: string, body: unknown): Promise<AuthResult<unknown>> {
    const sent = await this.send(path, body);
    if (!sent.ok) return sent;
    const { response, data } = sent.value;
    return response.ok ? ok(data) : ApiAuthClient.failure(response, data);
  }

  /**
   * Sends the request. A bot-checked route waits for a token and is never
   * sent without one; when the API turns the token down (expired or already
   * used) it gets a fresh token and is sent once more.
   */
  private async send(path: string, body: unknown): Promise<AuthResult<Answer>> {
    if (!BOT_CHECKED.has(path)) return this.request(path, body, undefined);
    const first = await this.checkedRequest(path, body);
    if (!first.ok || first.value.response.ok) return first;
    if (!BOT_REFUSALS.has(ApiAuthClient.code(first.value.data) ?? '')) return first;
    return this.checkedRequest(path, body);
  }

  private async checkedRequest(path: string, body: unknown): Promise<AuthResult<Answer>> {
    const token = await this.botCheck.token();
    if (!token && this.botCheck.required) return fail('bot_check');
    return this.request(path, body, token);
  }

  private async request(
    path: string,
    body: unknown,
    token: string | undefined,
  ): Promise<AuthResult<Answer>> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.apiUrl}/api/auth${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
          ...(token ? { 'x-captcha-response': token } : {}),
        },
        body: JSON.stringify(body),
      });
    } catch {
      return fail('network'); // offline, DNS failure, CORS: the screens say "check your connection"
    }
    return ok({ response, data: await ApiAuthClient.json(response) });
  }

  private static code(data: Record<string, unknown> | null): string | undefined {
    return typeof data?.code === 'string' ? data.code.toUpperCase() : undefined;
  }

  private static async json(response: Response): Promise<Record<string, unknown> | null> {
    try {
      const data: unknown = await response.json();
      return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
}
