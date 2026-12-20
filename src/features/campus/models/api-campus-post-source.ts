import {
  CAMPUS_CATEGORIES,
  CampusPost,
  type CampusCategory,
  type CampusPostSource,
  type PostBlock,
} from './campus-post';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function category(v: unknown): CampusCategory | null {
  return CAMPUS_CATEGORIES.find((c) => c.toLowerCase() === text(v).toLowerCase()) ?? null;
}

function block(raw: unknown): PostBlock[] {
  const b = (raw ?? {}) as Record<string, unknown>;
  if (b.kind === 'steps' && Array.isArray(b.items)) {
    const items = b.items.filter((i): i is string => typeof i === 'string' && i.length > 0);
    return items.length ? [{ kind: 'steps', items }] : [];
  }
  if ((b.kind === 'p' || b.kind === 'h' || b.kind === 'tip') && text(b.text)) {
    return [{ kind: b.kind, text: text(b.text) }];
  }
  return [];
}

/** "2026-11-12" for when it went live, in Kampala. */
function kampalaDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
}

/** One post from GET /blog/... as the app's CampusPost; null when it can't be read. */
export function postFromApi(raw: unknown): CampusPost | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const cat = category(r.category);
  const author = (r.author ?? {}) as Record<string, unknown>;
  const publishedOn = kampalaDate(text(r.publishedAt));
  if (!text(r.slug) || !cat || !text(r.title) || !publishedOn) return null;
  return new CampusPost(
    text(r.slug),
    cat,
    text(r.title),
    text(r.summary),
    { name: text(author.name) || 'A student' },
    typeof r.readMinutes === 'number' && r.readMinutes > 0 ? r.readMinutes : 1,
    publishedOn,
    Array.isArray(r.body) ? r.body.flatMap(block) : [],
    text(r.checkedAgainst) || undefined,
  );
}

/**
 * Live posts from the API: the list is one university's blog (the viewer's),
 * newest first; anyone can read them, no account needed.
 */
export class ApiCampusPostSource implements CampusPostSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly institutionSlug: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async list(): Promise<CampusPost[]> {
    const slug = encodeURIComponent(this.institutionSlug);
    const response = await this.fetcher(`${this.apiUrl}/blog/institutions/${slug}/posts`, {
      headers: { accept: 'application/json' },
    });
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`The blog API answered ${response.status}`);
    const body = (await response.json()) as { items?: unknown };
    const items = Array.isArray(body.items) ? body.items : [];
    return items.flatMap((item) => postFromApi(item) ?? []);
  }

  async find(slug: string): Promise<CampusPost | null> {
    const response = await this.fetcher(
      `${this.apiUrl}/blog/posts/${encodeURIComponent(slug.slice(0, 120))}`,
      { headers: { accept: 'application/json' } },
    );
    if (response.status === 404 || response.status === 400) return null;
    if (!response.ok) throw new Error(`The blog API answered ${response.status}`);
    return postFromApi(await response.json());
  }
}
