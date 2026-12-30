import { allowanceFromApi, citationsFromApi } from '@/features/magezi/models/api-magezi-source';
import type {
  QuizChoice,
  QuizDefinition,
  QuizProblem,
  QuizQuestion,
  QuizReportReason,
  QuizResult,
  QuizScope,
  QuizSource,
} from './quiz';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGE = 300;

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Error codes from the quiz routes, by HTTP status and `code`. */
export function quizProblem(status: number, code: unknown): QuizProblem {
  if (status === 401) return 'signed_out';
  if (status === 403) return code === 'CONFIRM_ADULT' ? 'confirm_adult' : 'confirm_account';
  if (status === 409) return code === 'ALREADY_REPORTED' ? 'already_reported' : 'no_notes';
  if (status === 404 || status === 400) return 'not_found';
  if (status === 429) return code === 'OUT_OF_CREDITS' ? 'out_of_credits' : 'too_many';
  if (status === 503) return 'off';
  if (status === 502) return 'unavailable';
  return 'network';
}

/** "from Lecture 5 and Past paper 2024": the files the questions came from. */
export function sourcesLine(titles: readonly string[], fromNotes: boolean): string {
  if (!fromNotes) return 'from general knowledge';
  const unique = [...new Set(titles)];
  if (unique.length === 0) return 'from your notes';
  if (unique.length === 1) return `from ${unique[0]}`;
  return `from ${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`;
}

function questionFromApi(raw: unknown, i: number): QuizQuestion | null {
  const q = record(raw);
  const options = Array.isArray(q.options) ? q.options.map(text) : [];
  const correct = q.correctIndex;
  if (!text(q.prompt) || options.length < 2 || options.some((o) => !o)) return null;
  if (typeof correct !== 'number' || !Number.isInteger(correct)) return null;
  if (correct < 0 || correct >= options.length) return null;
  return {
    id: `q${i + 1}`,
    prompt: text(q.prompt),
    options,
    correctIndex: correct,
    rightTitle: `Right, ${options[correct].charAt(0).toLowerCase()}${options[correct].slice(1)}`,
    explanation: text(q.explanation),
  };
}

/** The API's quiz, or null when it is malformed (a question we can't show is a broken quiz). */
export function quizFromApi(raw: unknown): QuizDefinition | null {
  const r = record(raw);
  if (!isId(r.id) || !Array.isArray(r.questions) || r.questions.length === 0) return null;
  const questions = r.questions.map(questionFromApi);
  if (questions.some((q) => q === null)) return null;
  const unit = record(r.courseUnit);
  const topic = record(r.topic);
  const resource = record(r.resource);
  const fromNotes = r.fromNotes !== false;
  const citations = citationsFromApi(r.sources);
  return {
    id: r.id,
    topicTitle: text(topic.title) || text(resource.title) || text(unit.title) || 'Quiz',
    sources: sourcesLine(
      citations.map((c) => c.title),
      fromNotes,
    ),
    courseUnitId: isId(unit.id) ? unit.id : null,
    courseUnitCode: text(unit.code),
    fromNotes,
    citations,
    questions: questions as QuizQuestion[],
  };
}

/** The scope as the API's query or body, or null when it holds no API ids (e.g. a preview unit). */
export function scopeForApi(scope: QuizScope): Record<string, string | number> | null {
  if (!isId(scope.courseUnitId)) return null;
  const out: Record<string, string | number> = { courseUnitId: scope.courseUnitId };
  if (isId(scope.topicId)) out.topicId = scope.topicId;
  if (isId(scope.resourceId)) {
    out.resourceId = scope.resourceId;
    const page = scope.pageNumber;
    if (typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= MAX_PAGE) {
      out.pageNumber = page;
    }
  }
  const about = text(scope.about).slice(0, 300);
  if (about) out.about = about;
  return out;
}

/** Quizzes on the API (they belong to the session cookie). */
export class ApiQuizSource implements QuizSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  private async send<T>(
    path: string,
    method: string,
    body: unknown,
    /** The value from the reply body; undefined when the body is malformed. */
    read: (body: unknown) => T | undefined,
  ): Promise<QuizResult<T>> {
    try {
      const response = await this.fetcher(`${this.apiUrl}${path}`, {
        method,
        credentials: 'include',
        cache: 'no-store',
        headers:
          body === undefined
            ? { accept: 'application/json' }
            : { accept: 'application/json', 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json: unknown =
        response.status === 204 ? null : await response.json().catch(() => null);
      if (!response.ok) {
        const r = record(json);
        return {
          ok: false,
          problem: quizProblem(response.status, r.code),
          allowance: allowanceFromApi(r.allowance),
        };
      }
      const value = read(json);
      return value === undefined ? { ok: false, problem: 'network' } : { ok: true, value };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async choice(scope: QuizScope): Promise<QuizResult<QuizChoice>> {
    const params = scopeForApi(scope);
    if (!params) return { ok: false, problem: 'not_found' };
    const query = new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(v)]),
    ).toString();
    return this.send(`/magezi/quizzes/choice?${query}`, 'GET', undefined, (raw) => {
      const r = record(raw);
      const p = record(r.practice);
      return {
        practice: isId(p.id) ? { id: p.id, fromNotes: p.fromNotes !== false } : null,
        notesMatch: r.notesMatch === true,
      };
    });
  }

  async create(
    scope: QuizScope,
    options: { general?: boolean } = {},
  ): Promise<QuizResult<QuizDefinition>> {
    const body = scopeForApi(scope);
    if (!body) return { ok: false, problem: 'not_found' };
    return this.send(
      '/magezi/quizzes',
      'POST',
      { ...body, ...(options.general ? { general: true } : {}) },
      (raw) => quizFromApi(record(raw).quiz) ?? undefined,
    );
  }

  async get(id: string): Promise<QuizResult<QuizDefinition>> {
    if (!isId(id)) return { ok: false, problem: 'not_found' };
    return this.send(
      `/magezi/quizzes/${id}`,
      'GET',
      undefined,
      (raw) => quizFromApi(raw) ?? undefined,
    );
  }

  async submit(
    id: string,
    answers: readonly number[],
  ): Promise<QuizResult<{ score: number; total: number }>> {
    return this.send(`/magezi/quizzes/${id}/attempts`, 'POST', { answers }, (raw) => {
      const r = record(raw);
      return typeof r.score === 'number' && typeof r.total === 'number'
        ? { score: r.score, total: r.total }
        : undefined;
    });
  }

  async rate(id: string, helpful: boolean): Promise<QuizResult<null>> {
    return this.send(`/magezi/quizzes/${id}/rating`, 'PUT', { helpful }, () => null);
  }

  async report(id: string, reason: QuizReportReason, note?: string): Promise<QuizResult<null>> {
    const trimmed = text(note).slice(0, 500);
    return this.send(
      `/magezi/quizzes/${id}/reports`,
      'POST',
      { reason, ...(trimmed ? { note: trimmed } : {}) },
      () => null,
    );
  }
}
