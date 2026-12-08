import type { PreviewSession } from './account';
import {
  type AuthClient,
  type AuthResult,
  fail,
  type LogInOutcome,
  ok,
  type SignUpInput,
  type VerifyInput,
} from './auth-client';
import { EmailAddress, type Identifier } from './contact';
import { PasswordStrength } from './password-strength';

/**
 * Stand-in for the API until its sign-in feature exists, so the screens can
 * be clicked through on staging and tested. Nothing is sent anywhere. Given a
 * PreviewSession, it remembers who confirmed their email or phone, so screens
 * that read the signed-in person (GET /me with the API) can be previewed too.
 *
 * Rules (also shown in the preview tips on each screen):
 * - code 123456 works, 000000 has expired, 999999 means too many tries;
 * - a password starting with "wrong" does not match;
 * - logging in with "unverified" in the email asks to confirm it first;
 * - logging in with "busy" in the email or phone shows the other-device screen.
 */
export class PreviewAuthClient implements AuthClient {
  static readonly CODE = '123456';
  readonly mode = 'preview' as const;

  constructor(
    private readonly delayMs = 700,
    private readonly now: () => number = () => Date.now(),
    private readonly session: PreviewSession | null = null,
  ) {}

  async signUp(input: SignUpInput): Promise<AuthResult> {
    await this.wait();
    if (!PasswordStrength.assess(input.password).acceptable) return fail('weak_password');
    return ok();
  }

  async sendVerificationCode(): Promise<AuthResult> {
    await this.wait();
    return ok();
  }

  async verifyContact(input: VerifyInput): Promise<AuthResult> {
    await this.wait();
    const result = this.checkCode(input.code);
    if (result.ok) this.remember(input);
    return result;
  }

  async logIn(input: {
    identifier: Identifier;
    password: string;
  }): Promise<AuthResult<LogInOutcome>> {
    await this.wait();
    const { identifier, password } = input;
    if (password.toLowerCase().startsWith('wrong')) return fail('invalid_credentials');
    if (identifier.value.includes('unverified')) {
      return ok({ status: 'verify_email', email: identifier.value });
    }
    if (identifier.value.includes('busy') || identifier.value.endsWith('000')) {
      const email = identifier.kind === 'email' ? identifier.value : 'nakato.sarah@gmail.com';
      return ok({
        status: 'other_device',
        channel: 'email',
        maskedContact: EmailAddress.mask(email),
        device: {
          name: 'Tecno Spark 20, Chrome',
          lastActiveAt: new Date(this.now() - 2 * 3_600_000).toISOString(),
          place: 'Kampala',
        },
      });
    }
    return ok({ status: 'signed_in' });
  }

  async requestPasswordReset(): Promise<AuthResult> {
    await this.wait();
    return ok();
  }

  async resetPassword(input: { code: string; password: string }): Promise<AuthResult> {
    await this.wait();
    if (!PasswordStrength.assess(input.password).acceptable) return fail('weak_password');
    return this.checkCode(input.code);
  }

  async takeOverDevice(input: { code: string }): Promise<AuthResult> {
    await this.wait();
    return this.checkCode(input.code);
  }

  /** Like the API: swaps an unconfirmed email; refuses a confirmed one. */
  async changeEmail(input: { newEmail: string }): Promise<AuthResult> {
    await this.wait();
    const current = this.session?.read();
    if (this.session && !current) return fail('signed_out');
    if (current?.emailVerified) return fail('email_confirmed');
    if (current && this.session) {
      this.session.save({ ...current, email: input.newEmail, emailVerified: false });
    }
    return ok();
  }

  async googleSignInUrl(): Promise<AuthResult<string>> {
    await this.wait();
    return fail('not_available');
  }

  /**
   * Like the API: a correct SMS code proves the phone only (the email stays
   * unconfirmed); a correct email code confirms the email.
   */
  private remember(input: VerifyInput): void {
    if (!this.session) return;
    const before = this.session.read();
    const same = before?.email === input.email ? before : null;
    const phone = input.channel === 'sms' ? input.phone : same?.phone;
    this.session.save({
      email: input.email,
      emailVerified: input.channel === 'email' || (same?.emailVerified ?? false),
      ...(phone ? { phone } : {}),
    });
  }

  private checkCode(code: string): AuthResult {
    if (code === '000000') return fail('expired_code');
    if (code === '999999') return fail('too_many_attempts', 600);
    return code === PreviewAuthClient.CODE ? ok() : fail('invalid_code');
  }

  private wait(): Promise<void> {
    return this.delayMs > 0
      ? new Promise((resolve) => setTimeout(resolve, this.delayMs))
      : Promise.resolve();
  }
}
