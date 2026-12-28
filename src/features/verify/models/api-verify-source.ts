import type { VerificationStatus, VerifyProblem, VerifyResult, VerifySource } from './verification';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const date = (v: unknown): Date | null => {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];

/** GET /me/verification (and the 200 answers of the POSTs) as the screen's status. */
export function statusFromApi(raw: unknown): VerificationStatus {
  const r = obj(raw);
  const v = r.verified ? obj(r.verified) : null;
  const verifiedAt = v ? date(v.verifiedAt) : null;
  const p = r.pending ? obj(r.pending) : null;
  const expiresAt = p ? date(p.expiresAt) : null;
  const resendAt = p ? date(p.resendAt) : null;
  const i = r.institution ? obj(r.institution) : null;
  return {
    verified:
      v && verifiedAt ? { method: str(v.method), email: str(v.email) || null, verifiedAt } : null,
    pending:
      p && str(p.email) && expiresAt && resendAt
        ? {
            email: str(p.email),
            expiresAt,
            resendAt,
            attemptsLeft: typeof p.attemptsLeft === 'number' ? p.attemptsLeft : 0,
          }
        : null,
    institution:
      i && str(i.id)
        ? {
            id: str(i.id),
            name: str(i.name),
            shortName: str(i.shortName),
            emailDomains: strings(i.emailDomains),
          }
        : null,
  };
}

const PROBLEMS: Record<string, VerifyProblem> = {
  PLACE_REQUIRED: 'place_required',
  ALREADY_VERIFIED: 'already_verified',
  EMAIL_DOMAIN_NOT_ALLOWED: 'email_domain',
  RESEND_TOO_SOON: 'resend_too_soon',
  NO_CODE: 'no_code',
  CODE_EXPIRED: 'code_expired',
  WRONG_CODE: 'wrong_code',
  TOO_MANY_ATTEMPTS: 'too_many_attempts',
  PLACE_CHANGED: 'place_changed',
  EMAIL_IN_USE: 'email_in_use',
};

/** Verification through the API; it belongs to the session cookie. */
export class ApiVerifySource implements VerifySource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  status(): Promise<VerifyResult> {
    return this.send('GET', '/me/verification');
  }

  sendCode(email: string): Promise<VerifyResult> {
    return this.send('POST', '/me/verification/university-email', { email });
  }

  confirm(code: string): Promise<VerifyResult> {
    return this.send('POST', '/me/verification/university-email/confirm', { code });
  }

  private async send(method: 'GET' | 'POST', path: string, body?: object): Promise<VerifyResult> {
    try {
      const response = await this.fetcher(`${this.apiUrl}${path}`, {
        method,
        credentials: 'include',
        headers: {
          accept: 'application/json',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (response.ok) return { ok: true, status: statusFromApi(await response.json()) };
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      const raw = obj(await response.json().catch(() => ({})));
      const problem = PROBLEMS[str(raw.code)];
      if (!problem) {
        return { ok: false, problem: response.status === 429 ? 'too_many' : 'network' };
      }
      const resendAt = date(raw.resendAt);
      return {
        ok: false,
        problem,
        ...(Array.isArray(raw.domains) ? { domains: strings(raw.domains) } : {}),
        ...(resendAt ? { resendAt } : {}),
        ...(typeof raw.attemptsLeft === 'number' ? { attemptsLeft: raw.attemptsLeft } : {}),
      };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
}
