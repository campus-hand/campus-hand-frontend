import type { ReaderPage } from './resource';
import type { ReaderPagesResult, ReaderPagesSource, UnavailableReason } from './reader-pages';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const REASONS: readonly UnavailableReason[] = ['not_supported_yet', 'unreadable', 'no_file'];

const positive = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

/** The body of GET /resources/:id/pages as a reader result. */
export function readerPagesFromApi(raw: unknown): ReaderPagesResult {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (r.status === 'processing') return { status: 'processing' };
  if (r.status === 'unavailable') {
    const reason = REASONS.includes(r.reason as UnavailableReason)
      ? (r.reason as UnavailableReason)
      : 'unreadable';
    return { status: 'unavailable', reason };
  }
  if (r.status !== 'ready') return { status: 'problem', problem: 'network' };
  const list = Array.isArray(r.pages) ? r.pages : [];
  const pages = list
    .flatMap((p: unknown): ReaderPage[] => {
      const x = (p ?? {}) as Record<string, unknown>;
      const number = positive(x.number);
      const width = positive(x.width);
      const height = positive(x.height);
      if (!number || !width || !height || typeof x.url !== 'string' || !x.url) return [];
      return [{ kind: 'image', number, url: x.url, width, height }];
    })
    .sort((a, b) => (a.kind === 'image' && b.kind === 'image' ? a.number - b.number : 0));
  if (pages.length === 0) return { status: 'unavailable', reason: 'unreadable' };
  const expires = typeof r.expiresAt === 'string' ? new Date(r.expiresAt) : null;
  return {
    status: 'ready',
    pages,
    expiresAt: expires && !Number.isNaN(expires.getTime()) ? expires : null,
  };
}

/**
 * Page images from the API. They need the session cookie and a confirmed
 * email or phone, so this runs in the browser.
 */
export class ApiReaderPagesSource implements ReaderPagesSource {
  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async load(resourceId: string): Promise<ReaderPagesResult> {
    try {
      const response = await this.fetcher(
        `${this.apiUrl}/resources/${encodeURIComponent(resourceId)}/pages`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { accept: 'application/json' },
        },
      );
      if (response.status === 401) return { status: 'problem', problem: 'signed_out' };
      if (response.status === 403) return { status: 'problem', problem: 'confirm' };
      if (response.status === 404 || response.status === 400) {
        return { status: 'problem', problem: 'missing' };
      }
      if (response.status === 503 || response.status === 502) {
        return { status: 'problem', problem: 'files_off' };
      }
      if (!response.ok) return { status: 'problem', problem: 'network' };
      return readerPagesFromApi(await response.json());
    } catch {
      return { status: 'problem', problem: 'network' };
    }
  }
}
