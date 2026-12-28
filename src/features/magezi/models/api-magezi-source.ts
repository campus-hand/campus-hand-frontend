import {
  MageziAllowance,
  type MageziAskResult,
  type MageziCitation,
  type MageziProblem,
  type MageziQuestion,
  type MageziSaveResult,
  type MageziSource,
  type MageziStatusResult,
} from './magezi';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const date = (v: unknown): Date | null => {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** The API's `allowance` object, or null when it is missing. */
export function allowanceFromApi(raw: unknown): MageziAllowance | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = record(raw);
  const free = record(r.free);
  const pro = r.pro && typeof r.pro === 'object' ? record(r.pro) : null;
  return new MageziAllowance(
    { left: num(free.left), perRefill: num(free.perRefill), nextRefillAt: date(free.nextRefillAt) },
    pro ? { left: num(pro.left), total: num(pro.total), blockEndsAt: date(pro.blockEndsAt) } : null,
    r.guardOn === true,
  );
}

/** The API's page limit for a file (MAX_PAGES on the backend). */
const MAX_PAGE = 300;

const validPage = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_PAGE;

/** The reply's `sources` (note pages the answer used), skipping anything malformed. */
export function citationsFromApi(raw: unknown): MageziCitation[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const s = record(item);
    if (typeof s.title !== 'string' || !s.title.trim() || !validPage(s.page)) return [];
    if (typeof s.resourceId !== 'string' || !UUID.test(s.resourceId)) return [];
    return [{ title: s.title.trim(), page: s.page, resourceId: s.resourceId }];
  });
}

/** Error codes from POST /magezi/ask, by HTTP status and `code`. */
export function askProblem(status: number, code: unknown): MageziProblem {
  if (status === 401) return 'signed_out';
  if (status === 403) return code === 'CONFIRM_ADULT' ? 'confirm_adult' : 'confirm_account';
  if (status === 404 || status === 400) return 'not_found';
  if (status === 429) return code === 'OUT_OF_CREDITS' ? 'out_of_credits' : 'too_many';
  if (status === 503) return 'off';
  if (status === 502) return 'unavailable';
  return 'network';
}

/** Magezi on the API (credits and settings belong to the session cookie). */
export class ApiMageziSource implements MageziSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  private send(path: string, method: string, body?: unknown): Promise<Response> {
    return this.fetcher(`${this.apiUrl}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      headers:
        body === undefined
          ? { accept: 'application/json' }
          : { accept: 'application/json', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async status(): Promise<MageziStatusResult> {
    try {
      const response = await this.send('/magezi/me', 'GET');
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (!response.ok) return { ok: false, problem: 'network' };
      const r = record(await response.json());
      const allowance = allowanceFromApi(r.allowance);
      if (!allowance) return { ok: false, problem: 'network' };
      return {
        ok: true,
        status: {
          available: r.available === true,
          confirmedAccount: r.confirmedAccount === true,
          adultConfirmed: r.adultConfirmed === true,
          trainingConsent: r.trainingConsent !== false,
          allowance,
        },
      };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async ask(question: MageziQuestion): Promise<MageziAskResult> {
    // The API only knows its own ids; a sample file or unit has nothing to answer from.
    const id = question.scope === 'page' ? question.resourceId : question.courseUnitId;
    if (question.scope !== 'campus' && !(id && UUID.test(id))) {
      return { ok: false, problem: 'not_found', allowance: null };
    }
    try {
      const response = await this.send('/magezi/ask', 'POST', {
        question: question.question,
        scope: question.scope,
        ...(question.scope === 'unit' ? { courseUnitId: id } : {}),
        ...(question.scope === 'page' ? { resourceId: id } : {}),
        ...(question.scope === 'page' && validPage(question.pageNumber)
          ? { pageNumber: question.pageNumber }
          : {}),
      });
      const body = record(await response.json().catch(() => ({})));
      if (!response.ok) {
        return {
          ok: false,
          problem: askProblem(response.status, body.code),
          allowance: allowanceFromApi(body.allowance),
        };
      }
      if (typeof body.text !== 'string') {
        return { ok: false, problem: 'network', allowance: null };
      }
      const followUps = Array.isArray(body.followUps)
        ? body.followUps.filter((f): f is string => typeof f === 'string').slice(0, 3)
        : [];
      const citations = citationsFromApi(body.sources);
      return {
        ok: true,
        answer: {
          text: body.text,
          followUps,
          ...(citations.length > 0 ? { citations } : {}),
          // "model" means nothing in the notes matched; older replies have no sources at all.
          ...(body.answeredFrom === 'model' ? { notFromNotes: true } : {}),
        },
        allowance: allowanceFromApi(body.allowance),
      };
    } catch {
      return { ok: false, problem: 'network', allowance: null };
    }
  }

  private async save(path: string, method: string, body?: unknown): Promise<MageziSaveResult> {
    try {
      const response = await this.send(path, method, body);
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      return response.ok ? { ok: true } : { ok: false, problem: 'network' };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  confirmAdult(): Promise<MageziSaveResult> {
    return this.save('/magezi/adult', 'POST');
  }

  setTrainingConsent(value: boolean): Promise<MageziSaveResult> {
    return this.save('/magezi/training-consent', 'PUT', { value });
  }
}
