import { type FilePut, xhrPut } from '@/lib/file-put';
import { type IdCheck, type IdCheckStatus, type IdPhotoInput, IdPhoto } from './student-id';
import type { VerificationStatus, VerifyProblem, VerifyResult, VerifySource } from './verification';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const date = (v: unknown): Date | null => {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];

const ID_STATUSES: ReadonlySet<string> = new Set<IdCheckStatus>([
  'awaiting_file',
  'open',
  'changes_requested',
  'approved',
  'rejected',
]);

/** A photo check from the API, or null when it is not one we understand. */
export function idCheckFromApi(raw: unknown): IdCheck | null {
  const c = obj(raw);
  const kind = str(c.kind);
  const status = str(c.status);
  if (!str(c.id) || !ID_STATUSES.has(status)) return null;
  if (kind !== 'student_id' && kind !== 'admission_letter') return null;
  return {
    id: str(c.id),
    kind,
    status: status as IdCheckStatus,
    regNumber: str(c.regNumber),
    submittedAt: date(c.submittedAt),
    decidedAt: date(c.decidedAt),
    reason: strOrNull(c.reason),
    note: strOrNull(c.note),
  };
}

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
      v && verifiedAt
        ? {
            method: str(v.method),
            email: str(v.email) || null,
            verifiedAt,
            expiresAt: date(v.expiresAt),
          }
        : null,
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
    idCheck: r.idCheck ? idCheckFromApi(r.idCheck) : null,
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
  REG_NUMBER_IN_USE: 'reg_number_in_use',
  CHECK_WAITING: 'check_waiting',
  FILE_TYPE_NOT_ALLOWED: 'photo_type',
  FILE_TOO_LARGE: 'photo_too_large',
  FILE_SIZE_MISMATCH: 'photo_refused',
  FILE_TYPE_MISMATCH: 'photo_refused',
  FILE_NOT_UPLOADED: 'upload_failed',
  CHECK_NOT_FOUND: 'upload_failed',
  UPLOADS_OFF: 'uploads_off',
};

type Answer = { ok: true; body: unknown } | Extract<VerifyResult, { ok: false }>;

/** Verification through the API; it belongs to the session cookie. */
export class ApiVerifySource implements VerifySource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
    private readonly put: FilePut = xhrPut,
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

  async sendIdPhoto(
    { kind, regNumber, photo }: IdPhotoInput,
    onProgress: (share: number) => void,
  ): Promise<VerifyResult> {
    const started = await this.call('POST', '/me/verification/student-id', {
      kind,
      regNumber,
      file: { name: IdPhoto.uploadName(photo), sizeBytes: photo.size },
    });
    if (!started.ok) return started;
    const body = obj(started.body);
    const checkId = str(obj(body.check).id);
    const upload = obj(body.upload);
    const url = str(upload.url);
    if (!checkId || !url) return { ok: false, problem: 'network' };
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(obj(upload.headers))) {
      if (typeof value === 'string') headers[name] = value;
    }
    onProgress(0);
    const arrived = await this.put(url, headers, photo, onProgress).catch(() => false);
    if (!arrived) return { ok: false, problem: 'upload_failed' };
    const finished = await this.call(
      'POST',
      `/me/verification/student-id/${encodeURIComponent(checkId)}/finish`,
    );
    if (!finished.ok) return finished;
    return this.status();
  }

  private async send(method: 'GET' | 'POST', path: string, body?: object): Promise<VerifyResult> {
    const answer = await this.call(method, path, body);
    return answer.ok ? { ok: true, status: statusFromApi(answer.body) } : answer;
  }

  private async call(method: 'GET' | 'POST', path: string, body?: object): Promise<Answer> {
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
      if (response.ok) return { ok: true, body: await response.json() };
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
