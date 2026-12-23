/** Why a reader reports a post: the campus blog rules. */
export type ReportReason =
  'personal_data' | 'harassment' | 'safety' | 'spam' | 'misleading' | 'off_topic' | 'other';

export const REPORT_REASONS: readonly { key: ReportReason; label: string }[] = [
  { key: 'personal_data', label: 'Shares someone’s personal details' },
  { key: 'harassment', label: 'Attacks a person or group' },
  { key: 'safety', label: 'Threats or self-harm' },
  { key: 'spam', label: 'An ad or spam' },
  { key: 'misleading', label: 'False or misleading' },
  { key: 'off_topic', label: 'Not about campus' },
  { key: 'other', label: 'Something else' },
];

/** The most a reader writes about it. */
export const REPORT_NOTE_MAX = 500;

export type ReportProblem = 'signed_out' | 'not_found' | 'too_many' | 'needs_note' | 'network';

export type ReportResult = { ok: true } | { ok: false; problem: ReportProblem };

export interface PostReportSource {
  report(slug: string, reason: ReportReason, note: string): Promise<ReportResult>;
}

/** "Something else" needs a few words; the rest can be sent as they are. */
export function reportProblem(reason: ReportReason | null, note: string): ReportProblem | null {
  if (reason === 'other' && !note.trim()) return 'needs_note';
  return null;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** Reports go to the API with the session cookie (signed-in readers only). */
export class ApiPostReportSource implements PostReportSource {
  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async report(slug: string, reason: ReportReason, note: string): Promise<ReportResult> {
    const problem = reportProblem(reason, note);
    if (problem) return { ok: false, problem };
    const clean = note.trim().slice(0, REPORT_NOTE_MAX);
    try {
      const response = await this.fetcher(
        `${this.apiUrl}/blog/posts/${encodeURIComponent(slug)}/reports`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify(clean ? { reason, note: clean } : { reason }),
        },
      );
      if (response.ok) return { ok: true };
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 404) return { ok: false, problem: 'not_found' };
      if (response.status === 429) return { ok: false, problem: 'too_many' };
      return { ok: false, problem: 'network' };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
}

/** The preview takes every report and keeps none. */
export class PreviewPostReportSource implements PostReportSource {
  async report(_slug: string, reason: ReportReason, note: string): Promise<ReportResult> {
    const problem = reportProblem(reason, note);
    return problem ? { ok: false, problem } : { ok: true };
  }
}

export interface PostReportEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  appEnv?: string;
  apiUrl?: string;
}

/** Same rule as sign-in (reports need the API's session). */
export function createPostReportSource(
  env: PostReportEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): PostReportSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  return useApi
    ? new ApiPostReportSource(env.apiUrl ?? 'http://localhost:4000')
    : new PreviewPostReportSource();
}
