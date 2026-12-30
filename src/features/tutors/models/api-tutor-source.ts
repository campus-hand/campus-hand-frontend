import {
  CHECKS,
  initialsOf,
  type TeachingMode,
  type TutorProfile,
  type TutorUnit,
  toneFor,
  type WeeklyHour,
} from './tutors';
import type {
  ApplicationInput,
  MyTutorProfile,
  MyTutoring,
  ProfileChanges,
  ReceivedRequest,
  RequestInput,
  RequestStatus,
  SentRequest,
  TutorApplication,
  TutoringProblem,
  TutoringResult,
  TutorSource,
} from './tutoring';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const date = (v: unknown): Date => new Date(typeof v === 'string' ? v : 0);

const STATUSES: RequestStatus[] = ['open', 'accepted', 'declined', 'expired', 'cancelled'];

/** Reads the API's tutoring answers into the screens' shapes. */
export class TutoringJson {
  static unit(raw: unknown): TutorUnit {
    const u = obj(raw);
    return { id: str(u.id), code: str(u.code), title: str(u.title), grade: strOrNull(u.grade) };
  }

  static hours(raw: unknown): WeeklyHour[] {
    return list(raw).map((h) => {
      const r = obj(h);
      return { day: num(r.day), from: str(r.from), to: str(r.to) };
    });
  }

  static tutor(raw: unknown): TutorProfile | null {
    const t = obj(raw);
    const id = str(t.id);
    if (!id) return null;
    const name = str(t.name);
    const kind = t.kind === 'external' ? 'external' : 'student';
    const programme = t.programme ? obj(t.programme) : null;
    const rating = t.rating ? obj(t.rating) : null;
    return {
      id,
      name,
      initials: initialsOf(name),
      tone: toneFor(id),
      kind,
      roleLine:
        kind === 'student'
          ? `Senior student, Year ${num(programme?.yearOfStudy)} ${str(programme?.name)}`.trim()
          : str(t.headline) || 'Graduate tutor',
      check: t.check === 'id_and_degree' ? CHECKS.id_and_degree : CHECKS.results_slip,
      units: list(t.units).map((u) => TutoringJson.unit(u)),
      bio: str(t.bio),
      teachingModes: list(t.teachingModes).filter(
        (m): m is TeachingMode => m === 'in_person' || m === 'online',
      ),
      weeklyHours: TutoringJson.hours(t.weeklyHours),
      rating: rating ? { average: num(rating.average), count: num(rating.count) } : null,
      sessions: num(t.sessions),
      takingRequests: t.takingRequests === true,
    };
  }

  static myProfile(raw: unknown): MyTutorProfile | null {
    const base = TutoringJson.tutor(raw);
    if (!base) return null;
    const t = obj(raw);
    return {
      ...base,
      headline: strOrNull(t.headline),
      whatsapp: strOrNull(t.whatsapp),
      phone: strOrNull(t.phone),
      paused: t.paused === true,
    };
  }

  static application(raw: unknown): TutorApplication | null {
    const a = obj(raw);
    if (!str(a.id)) return null;
    return {
      id: str(a.id),
      kind: a.kind === 'external' ? 'external' : 'student',
      status: str(a.status) as TutorApplication['status'],
      units: list(a.units).map((u) => {
        const r = obj(u);
        return {
          ...TutoringJson.unit(u),
          decision: (str(r.decision) || 'pending') as 'pending' | 'approved' | 'declined',
        };
      }),
      reason: strOrNull(a.reason),
      note: strOrNull(a.note),
    };
  }

  private static base(raw: unknown) {
    const r = obj(raw);
    const rating = r.rating ? obj(r.rating) : null;
    const status = STATUSES.find((s) => s === r.status) ?? 'open';
    return {
      id: str(r.id),
      status,
      unit: TutoringJson.unit(r.unit),
      message: str(r.message),
      preferredTimes: list(r.preferredTimes).map(str),
      createdAt: date(r.createdAt),
      expiresAt: date(r.expiresAt),
      declineReason: strOrNull(r.declineReason),
      rating: rating ? { stars: num(rating.stars), review: strOrNull(rating.review) } : null,
    };
  }

  static sent(raw: unknown): SentRequest {
    const r = obj(raw);
    const tutor = obj(r.tutor);
    const contact = r.contact ? obj(r.contact) : null;
    return {
      ...TutoringJson.base(raw),
      tutor: { id: str(tutor.id), name: str(tutor.name) },
      contact: contact
        ? { whatsapp: strOrNull(contact.whatsapp), phone: strOrNull(contact.phone) }
        : null,
      canRate: r.canRate === true,
    };
  }

  static received(raw: unknown): ReceivedRequest {
    const r = obj(raw);
    const student = obj(r.student);
    const programme = student.programme ? obj(student.programme) : null;
    return {
      ...TutoringJson.base(raw),
      student: {
        name: str(student.name),
        programme: programme ? `${str(programme.name)}, Year ${num(programme.yearOfStudy)}` : null,
      },
    };
  }
}

const CODES: Record<string, TutoringProblem> = {
  VERIFIED_STUDENT_REQUIRED: 'verify_required',
  CONFIRMED_CONTACT_REQUIRED: 'confirm_account',
  NOT_SENIOR: 'not_senior',
  PLACE_REQUIRED: 'place_required',
  TUTOR_NOT_FOUND: 'not_found',
  REQUEST_NOT_FOUND: 'not_found',
  APPLICATION_NOT_FOUND: 'not_found',
  UNIT_NOT_FOUND: 'not_found',
  INSTITUTION_NOT_FOUND: 'not_found',
  NOT_A_TUTOR: 'not_found',
  TUTOR_NOT_TAKING_REQUESTS: 'not_taking',
  NOT_FOR_THIS_UNIT: 'not_for_unit',
  OWN_PROFILE: 'own_profile',
  REQUEST_OPEN: 'request_open',
  TOO_MANY_OPEN: 'too_many_open',
  REQUEST_NOT_OPEN: 'not_open',
  CANNOT_RATE: 'cannot_rate',
  ALREADY_RATED: 'cannot_rate',
  CONTACT_REQUIRED: 'contact_required',
  PHONE_INVALID: 'phone_invalid',
  HOURS_INVALID: 'hours_invalid',
  UNIT_ALREADY_APPROVED: 'unit_approved',
  APPLICATION_WAITING: 'application_waiting',
  GRADE_REQUIRED: 'grade_required',
  KIND_MISMATCH: 'invalid',
  FILE_TYPE_NOT_ALLOWED: 'file_type',
  FILE_TOO_LARGE: 'file_too_large',
  EVIDENCE_MISSING: 'upload_failed',
  FILE_NOT_UPLOADED: 'upload_failed',
  FILE_SIZE_MISMATCH: 'upload_failed',
  FILE_TYPE_MISMATCH: 'file_type',
  UPLOADS_OFF: 'uploads_off',
};

/** Reads an error answer: the API's code first, then the HTTP status. */
async function problemOf(response: Response): Promise<TutoringProblem> {
  let code: unknown;
  try {
    code = obj(await response.json()).code;
  } catch {
    code = undefined;
  }
  if (typeof code === 'string' && CODES[code]) return CODES[code];
  if (response.status === 401) return 'signed_out';
  if (response.status === 403) return 'verify_required';
  if (response.status === 404) return 'not_found';
  if (response.status === 429) return 'too_many';
  if (response.status === 400) return 'invalid';
  return 'network';
}

/** Tutoring from the Campus Hand API, with the browser's session cookie. */
export class ApiTutorSource implements TutorSource {
  readonly mode = 'api';

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  private async call<T>(
    path: string,
    init: RequestInit,
    read: (data: unknown) => T | null,
  ): Promise<TutoringResult<T>> {
    try {
      const response = await this.fetcher(`${this.apiUrl}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
          accept: 'application/json',
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
      });
      if (!response.ok) return { ok: false, problem: await problemOf(response) };
      const value = read(await response.json());
      return value === null ? { ok: false, problem: 'network' } : { ok: true, value };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  private post<T>(path: string, body: unknown, read: (data: unknown) => T | null) {
    return this.call(path, { method: 'POST', body: JSON.stringify(body) }, read);
  }

  list() {
    return this.call('/tutors', { method: 'GET' }, (data) =>
      list(obj(data).tutors)
        .map((t) => TutoringJson.tutor(t))
        .filter((t): t is TutorProfile => t !== null),
    );
  }

  find(id: string) {
    return this.call(`/tutors/${encodeURIComponent(id)}`, { method: 'GET' }, TutoringJson.tutor);
  }

  sendRequest(tutorId: string, input: RequestInput) {
    return this.post(
      `/tutors/${encodeURIComponent(tutorId)}/requests`,
      {
        courseUnitId: input.courseUnitId,
        message: input.message.trim(),
        preferredTimes: input.preferredTimes.map((t) => t.trim()).filter(Boolean),
      },
      TutoringJson.sent,
    );
  }

  sent() {
    return this.call('/me/tutoring/requests/sent', { method: 'GET' }, (data) =>
      list(obj(data).requests).map((r) => TutoringJson.sent(r)),
    );
  }

  cancel(requestId: string) {
    return this.post(
      `/me/tutoring/requests/${encodeURIComponent(requestId)}/cancel`,
      {},
      TutoringJson.sent,
    );
  }

  rate(requestId: string, stars: number, review: string) {
    const text = review.trim();
    return this.post(
      `/me/tutoring/requests/${encodeURIComponent(requestId)}/rating`,
      { stars, ...(text ? { review: text } : {}) },
      TutoringJson.sent,
    );
  }

  mine() {
    return this.call('/me/tutoring', { method: 'GET' }, (data): MyTutoring => {
      const d = obj(data);
      return {
        profile: d.profile ? TutoringJson.myProfile(d.profile) : null,
        application: d.application ? TutoringJson.application(d.application) : null,
      };
    });
  }

  received() {
    return this.call('/me/tutoring/requests/received', { method: 'GET' }, (data) =>
      list(obj(data).requests).map((r) => TutoringJson.received(r)),
    );
  }

  accept(requestId: string) {
    return this.post(
      `/me/tutoring/requests/${encodeURIComponent(requestId)}/accept`,
      {},
      TutoringJson.received,
    );
  }

  decline(requestId: string, reason: string) {
    return this.post(
      `/me/tutoring/requests/${encodeURIComponent(requestId)}/decline`,
      { reason },
      TutoringJson.received,
    );
  }

  updateProfile(changes: ProfileChanges) {
    return this.call(
      '/me/tutoring/profile',
      { method: 'PUT', body: JSON.stringify(changes) },
      TutoringJson.myProfile,
    );
  }

  async apply(input: ApplicationInput): Promise<TutoringResult<TutorApplication>> {
    const started = await this.post(
      '/me/tutoring/applications',
      {
        kind: input.kind,
        ...(input.headline ? { headline: input.headline.trim() } : {}),
        units: input.units,
        files: input.files.map((f) => ({
          kind: f.kind,
          name: f.file.name,
          sizeBytes: f.file.size,
        })),
      },
      (data) => {
        const d = obj(data);
        const application = TutoringJson.application(d.application);
        return application
          ? {
              application,
              uploads: list(d.uploads).map((u) => {
                const r = obj(u);
                return { kind: str(r.kind), url: str(r.url), headers: obj(r.headers) };
              }),
            }
          : null;
      },
    );
    if (!started.ok) return started;
    const { application, uploads } = started.value;
    for (const upload of uploads) {
      const file = input.files.find((f) => f.kind === upload.kind)?.file;
      if (!file) return { ok: false, problem: 'upload_failed' };
      try {
        const sent = await this.fetcher(upload.url, {
          method: 'PUT',
          body: file,
          headers: upload.headers as Record<string, string>,
        });
        if (!sent.ok) return { ok: false, problem: 'upload_failed' };
      } catch {
        return { ok: false, problem: 'upload_failed' };
      }
    }
    return this.post(
      `/me/tutoring/applications/${encodeURIComponent(application.id)}/finish`,
      {},
      TutoringJson.application,
    );
  }
}
