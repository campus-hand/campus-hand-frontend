import type {
  PlaceInstitution,
  PlaceProblem,
  PlaceProgramme,
  PlaceResult,
  PlaceSource,
  PlaceSummary,
  SetPlace,
  StudentPlace,
} from './place';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const date = (v: unknown): Date | null => {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

function institutionFromApi(raw: unknown): PlaceInstitution | null {
  const r = obj(raw);
  const institution = {
    id: str(r.id),
    slug: str(r.slug),
    name: str(r.name),
    shortName: str(r.shortName),
  };
  return institution.id && institution.slug && institution.name ? institution : null;
}

function programmeFromApi(raw: unknown): PlaceProgramme | null {
  const r = obj(raw);
  const programme = {
    id: str(r.id),
    code: str(r.code),
    name: str(r.name),
    durationYears: num(r.durationYears),
  };
  return programme.id && programme.name && programme.durationYears > 0 ? programme : null;
}

/** GET or PUT /me/place as the picker's summary. */
export function placeFromApi(raw: unknown): PlaceSummary {
  const r = obj(raw);
  const p = r.place ? obj(r.place) : null;
  const institution = p ? institutionFromApi(p.institution) : null;
  const programme = p ? programmeFromApi(p.programme) : null;
  const place: StudentPlace | null =
    p && institution && programme && num(p.yearOfStudy) > 0
      ? {
          institution,
          programme,
          yearOfStudy: num(p.yearOfStudy),
          semester: num(p.semester) || 1,
        }
      : null;
  return { place, institutionLockedUntil: date(r.institutionLockedUntil) };
}

const PROBLEMS: Record<string, PlaceProblem> = {
  INSTITUTION_LOCKED: 'institution_locked',
  INSTITUTION_NOT_FOUND: 'institution_not_found',
  PROGRAMME_NOT_FOUND: 'programme_not_found',
  YEAR_OUT_OF_RANGE: 'year_out_of_range',
};

/** The student's place from the API (it belongs to the session cookie), and the public catalogue. */
export class ApiPlaceSource implements PlaceSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async current(): Promise<PlaceResult> {
    return this.send('GET');
  }

  async save(input: SetPlace): Promise<PlaceResult> {
    return this.send('PUT', input);
  }

  async institutions(): Promise<PlaceInstitution[] | null> {
    const body = await this.getJson('/catalogue/institutions');
    if (!body) return null;
    const items = Array.isArray(body.items) ? body.items : [];
    return items.flatMap((i: unknown) => institutionFromApi(i) ?? []);
  }

  async programmes(institutionSlug: string): Promise<PlaceProgramme[] | null> {
    const body = await this.getJson(
      `/catalogue/institutions/${encodeURIComponent(institutionSlug)}/programmes`,
    );
    if (!body) return null;
    const items = Array.isArray(body.items) ? body.items : [];
    return items.flatMap((p: unknown) => programmeFromApi(p) ?? []);
  }

  async termUnitCodes(programmeId: string, year: number, semester: number): Promise<string[]> {
    const query = new URLSearchParams({ year: String(year), semester: String(semester) });
    const body = await this.getJson(
      `/catalogue/programmes/${encodeURIComponent(programmeId)}/course-units?${query.toString()}`,
    );
    const items = body && Array.isArray(body.items) ? body.items : [];
    return items.flatMap((u: unknown) => {
      const code = str(obj(u).code);
      return code ? [code] : [];
    });
  }

  private async send(method: 'GET' | 'PUT', input?: SetPlace): Promise<PlaceResult> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/place`, {
        method,
        credentials: 'include',
        headers: {
          accept: 'application/json',
          ...(input ? { 'content-type': 'application/json' } : {}),
        },
        ...(input ? { body: JSON.stringify(input) } : {}),
      });
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 429) return { ok: false, problem: 'too_many' };
      if (!response.ok) {
        const body = obj(await response.json().catch(() => ({})));
        const problem = PROBLEMS[str(body.code)];
        if (!problem) return { ok: false, problem: 'network' };
        const nextChangeAt = date(body.nextChangeAt);
        return nextChangeAt ? { ok: false, problem, nextChangeAt } : { ok: false, problem };
      }
      return { ok: true, summary: placeFromApi(await response.json()) };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  private async getJson(path: string): Promise<Raw | null> {
    try {
      const response = await this.fetcher(`${this.apiUrl}${path}`, {
        method: 'GET',
        headers: { accept: 'application/json' },
      });
      if (!response.ok) return null;
      return obj(await response.json());
    } catch {
      return null;
    }
  }
}
