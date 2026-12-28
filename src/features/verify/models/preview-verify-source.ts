import type { PlaceSource } from '@/features/place/models/place';
import { PreviewPlaceSource, type PlaceStore } from '@/features/place/models/preview-place-source';
import {
  UniversityEmail,
  type VerificationStatus,
  type VerifyResult,
  type VerifySource,
} from './verification';

const KEY = 'ch-verify-preview';
const MINUTE_MS = 60_000;
/** Same rules as the API: 10 minutes, 5 tries, a new code after a minute. */
const RULES = { minutes: 10, attempts: 5, resendSeconds: 60 } as const;

interface Stored {
  institutionId: string;
  verified?: { email: string; at: number };
  pending?: { email: string; sentAt: number; attempts: number };
}

function browserStore(): PlaceStore {
  try {
    return window.sessionStorage;
  } catch {
    const items = new Map<string, string>();
    return {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
    };
  }
}

/**
 * Verification without the API, for previews: the institution comes from
 * the preview place, its email domain is students.<slug>.ac.ug, and the code
 * is always 123456 (000000 has expired). Kept for this browser tab.
 */
export class PreviewVerifySource implements VerifySource {
  readonly mode = 'preview' as const;
  static readonly CODE = '123456';
  static readonly EXPIRED_CODE = '000000';

  static domainFor(slug: string): string {
    return `students.${slug}.ac.ug`;
  }

  constructor(
    private readonly store: PlaceStore = browserStore(),
    private readonly places: PlaceSource = new PreviewPlaceSource(store),
    private readonly now: () => number = () => Date.now(),
  ) {}

  async status(): Promise<VerifyResult> {
    const place = await this.place();
    return { ok: true, status: this.statusFor(place, this.read(place?.id)) };
  }

  async sendCode(raw: string): Promise<VerifyResult> {
    const place = await this.place();
    if (!place) return { ok: false, problem: 'place_required' };
    const stored = this.read(place.id) ?? { institutionId: place.id };
    if (stored.verified) return { ok: false, problem: 'already_verified' };
    const email = UniversityEmail.normalise(raw);
    if (!UniversityEmail.onDomain(email, place.emailDomains)) {
      return { ok: false, problem: 'email_domain', domains: place.emailDomains };
    }
    if (stored.pending) {
      const resendAt = stored.pending.sentAt + RULES.resendSeconds * 1000;
      if (resendAt > this.now()) {
        return { ok: false, problem: 'resend_too_soon', resendAt: new Date(resendAt) };
      }
    }
    this.write({ ...stored, pending: { email, sentAt: this.now(), attempts: 0 } });
    return this.status();
  }

  async confirm(code: string): Promise<VerifyResult> {
    const place = await this.place();
    const stored = this.read(place?.id);
    const pending = stored?.pending;
    if (!place || !stored || !pending) return { ok: false, problem: 'no_code' };
    if (pending.attempts >= RULES.attempts) return { ok: false, problem: 'too_many_attempts' };
    const expired =
      code === PreviewVerifySource.EXPIRED_CODE ||
      this.now() >= pending.sentAt + RULES.minutes * MINUTE_MS;
    if (expired) return { ok: false, problem: 'code_expired' };
    if (code !== PreviewVerifySource.CODE) {
      const attempts = pending.attempts + 1;
      this.write({ ...stored, pending: { ...pending, attempts } });
      const attemptsLeft = RULES.attempts - attempts;
      return attemptsLeft > 0
        ? { ok: false, problem: 'wrong_code', attemptsLeft }
        : { ok: false, problem: 'too_many_attempts' };
    }
    this.write({ institutionId: place.id, verified: { email: pending.email, at: this.now() } });
    return this.status();
  }

  private async place() {
    const result = await this.places.current();
    const place = result.ok ? result.summary.place : null;
    if (!place) return null;
    const { id, name, shortName, slug } = place.institution;
    return { id, name, shortName, emailDomains: [PreviewVerifySource.domainFor(slug)] };
  }

  private statusFor(
    institution: VerificationStatus['institution'],
    stored: Stored | null,
  ): VerificationStatus {
    if (!institution) return { verified: null, pending: null, institution: null };
    if (stored?.verified) {
      return {
        verified: {
          method: 'university_email',
          email: stored.verified.email,
          verifiedAt: new Date(stored.verified.at),
        },
        pending: null,
        institution,
      };
    }
    const p = stored?.pending;
    return {
      verified: null,
      pending: p
        ? {
            email: p.email,
            expiresAt: new Date(p.sentAt + RULES.minutes * MINUTE_MS),
            resendAt: new Date(p.sentAt + RULES.resendSeconds * 1000),
            attemptsLeft: Math.max(0, RULES.attempts - p.attempts),
          }
        : null,
      institution,
    };
  }

  /** What is stored, if it is for this institution (moving drops it, as on the API). */
  private read(institutionId: string | undefined): Stored | null {
    if (!institutionId) return null;
    try {
      const raw = this.store.getItem(KEY);
      const stored = raw ? (JSON.parse(raw) as Stored) : null;
      return stored?.institutionId === institutionId ? stored : null;
    } catch {
      return null;
    }
  }

  private write(stored: Stored): void {
    this.store.setItem(KEY, JSON.stringify(stored));
  }
}
