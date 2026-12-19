import type { RatingResult, RatingsSource, RatingSummary } from './ratings';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** The body of GET or PUT /resources/:id/rating. */
export function ratingSummaryFromApi(raw: unknown): RatingSummary {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const mine = (r.mine && typeof r.mine === 'object' ? r.mine : null) as Record<
    string,
    unknown
  > | null;
  return {
    average: typeof r.average === 'number' && Number.isFinite(r.average) ? r.average : null,
    count: typeof r.count === 'number' && Number.isFinite(r.count) ? r.count : 0,
    mine:
      mine && typeof mine.stars === 'number'
        ? { stars: mine.stars, comment: typeof mine.comment === 'string' ? mine.comment : null }
        : null,
  };
}

/** Ratings on the API; they belong to the session cookie, so this runs in the browser. */
export class ApiRatingsSource implements RatingsSource {
  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  summary(resourceId: string): Promise<RatingResult> {
    return this.call(resourceId, { method: 'GET' });
  }

  rate(resourceId: string, stars: number): Promise<RatingResult> {
    return this.call(resourceId, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stars }),
    });
  }

  private async call(resourceId: string, init: RequestInit): Promise<RatingResult> {
    try {
      const response = await this.fetcher(
        `${this.apiUrl}/resources/${encodeURIComponent(resourceId)}/rating`,
        {
          ...init,
          credentials: 'include',
          cache: 'no-store',
          headers: { accept: 'application/json', ...(init.headers ?? {}) },
        },
      );
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 403) {
        const body = (await response.json().catch(() => ({}))) as { code?: unknown };
        return { ok: false, problem: body.code === 'OWN_UPLOAD' ? 'own_upload' : 'confirm' };
      }
      if (response.status === 404) return { ok: false, problem: 'missing' };
      if (response.status === 429) return { ok: false, problem: 'too_many' };
      if (!response.ok) return { ok: false, problem: 'network' };
      return { ok: true, summary: ratingSummaryFromApi(await response.json()) };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
}
