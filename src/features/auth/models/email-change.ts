import { EmailAddress } from './contact';

export type EmailChangeError = 'invalid' | 'same';

/** Checks the new address typed to replace an unconfirmed email. */
export class EmailChange {
  static check(
    current: string,
    input: string,
  ): { ok: true; value: string } | { ok: false; error: EmailChangeError } {
    const email = EmailAddress.parse(input);
    if (!email) return { ok: false, error: 'invalid' };
    if (email.value === current.trim().toLowerCase()) return { ok: false, error: 'same' };
    return { ok: true, value: email.value };
  }
}
