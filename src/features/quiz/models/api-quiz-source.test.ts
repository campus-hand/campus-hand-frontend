import { describe, expect, it, vi } from 'vitest';
import {
  ApiQuizSource,
  quizFromApi,
  quizProblem,
  scopeForApi,
  sourcesLine,
} from './api-quiz-source';
import { createQuizSource } from './create-quiz-source';
import { PreviewQuizSource } from './preview-quiz-source';
import { scopeFromQuery } from './quiz-scope';

const UNIT = '0b9c6a52-4a0e-4bd6-9a52-1f5b0c3d2e10';
const TOPIC = '1c9c6a52-4a0e-4bd6-9a52-1f5b0c3d2e11';
const FILE = '6f1d2c3b-7a8e-4f90-8123-4567890abcde';
const QUIZ = '7a1d2c3b-7a8e-4f90-8123-4567890abcd0';

const question = (prompt: string) => ({
  prompt,
  options: ['Stack', 'Queue', 'Tree', 'Graph'],
  correctIndex: 1,
  explanation: 'First in, first out.',
});

const apiQuiz = {
  id: QUIZ,
  courseUnit: { id: UNIT, code: 'CSC 2100', title: 'Data Structures' },
  topic: { id: TOPIC, title: 'Queues' },
  resource: null,
  fromNotes: true,
  questions: [question('Which is FIFO?'), question('Which is FIFO again?')],
  sources: [
    { title: 'Lecture 3', page: 2, resourceId: FILE },
    { title: 'Lecture 3', page: 4, resourceId: FILE },
  ],
  createdAt: '2026-12-29T10:00:00.000Z',
};

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function source(response: Response | Error) {
  const fetcher = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  return { quizzes: new ApiQuizSource('https://api.test', fetcher), fetcher };
}

const sent = (fetcher: ReturnType<typeof source>['fetcher']) => {
  const [url, init] = fetcher.mock.calls[0];
  return {
    url,
    method: init?.method,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
};

describe('quizFromApi', () => {
  it('maps a quiz, naming it after its topic and its files', () => {
    const quiz = quizFromApi(apiQuiz)!;
    expect(quiz).toMatchObject({
      id: QUIZ,
      topicTitle: 'Queues',
      sources: 'from Lecture 3',
      courseUnitId: UNIT,
      courseUnitCode: 'CSC 2100',
      fromNotes: true,
    });
    expect(quiz.citations).toHaveLength(2);
    expect(quiz.questions[0]).toMatchObject({ id: 'q1', rightTitle: 'Right, queue' });
  });

  it('marks a general quiz and falls back to the unit title', () => {
    const quiz = quizFromApi({ ...apiQuiz, topic: null, fromNotes: false, sources: [] })!;
    expect(quiz.topicTitle).toBe('Data Structures');
    expect(quiz.sources).toBe('from general knowledge');
    expect(quiz.fromNotes).toBe(false);
  });

  it('refuses a quiz with a question it cannot show', () => {
    expect(quizFromApi(null)).toBeNull();
    expect(quizFromApi({ ...apiQuiz, questions: [] })).toBeNull();
    expect(
      quizFromApi({ ...apiQuiz, questions: [{ ...question('Bad'), correctIndex: 7 }] }),
    ).toBeNull();
    expect(
      quizFromApi({ ...apiQuiz, questions: [{ ...question('Bad'), options: ['', 'a'] }] }),
    ).toBeNull();
  });
});

describe('sourcesLine', () => {
  it('joins file names', () => {
    expect(sourcesLine([], true)).toBe('from your notes');
    expect(sourcesLine(['A', 'B', 'A', 'C'], true)).toBe('from A, B and C');
  });
});

describe('quizProblem', () => {
  it('reads statuses and codes', () => {
    expect(quizProblem(401, null)).toBe('signed_out');
    expect(quizProblem(403, 'CONFIRM_ADULT')).toBe('confirm_adult');
    expect(quizProblem(403, 'CONFIRM_ACCOUNT')).toBe('confirm_account');
    expect(quizProblem(409, 'NO_NOTES')).toBe('no_notes');
    expect(quizProblem(409, 'ALREADY_REPORTED')).toBe('already_reported');
    expect(quizProblem(404, 'QUIZ_NOT_FOUND')).toBe('not_found');
    expect(quizProblem(429, 'OUT_OF_CREDITS')).toBe('out_of_credits');
    expect(quizProblem(429, null)).toBe('too_many');
    expect(quizProblem(503, null)).toBe('off');
    expect(quizProblem(502, null)).toBe('unavailable');
    expect(quizProblem(500, null)).toBe('network');
  });
});

describe('scopes', () => {
  it('sends only API ids, and a page only with its file', () => {
    expect(scopeForApi({ courseUnitId: 'csc-2100' })).toBeNull();
    expect(
      scopeForApi({
        courseUnitId: UNIT,
        topicId: 'csc-2100-t4',
        pageNumber: 3,
        about: `  ${'x'.repeat(400)} `,
      }),
    ).toEqual({ courseUnitId: UNIT, about: 'x'.repeat(300) });
    expect(scopeForApi({ courseUnitId: UNIT, resourceId: FILE, pageNumber: 3 })).toEqual({
      courseUnitId: UNIT,
      resourceId: FILE,
      pageNumber: 3,
    });
  });

  it('reads the start page query', () => {
    expect(scopeFromQuery({})).toBeNull();
    expect(scopeFromQuery({ unit: UNIT, code: 'CSC 2100', topic: TOPIC, page: '0' })).toEqual({
      courseUnitId: UNIT,
      courseUnitCode: 'CSC 2100',
      topicId: TOPIC,
      resourceId: undefined,
      pageNumber: undefined,
      about: undefined,
    });
    expect(scopeFromQuery({ unit: UNIT, file: FILE, page: '4', about: 'heaps' })).toMatchObject({
      resourceId: FILE,
      pageNumber: 4,
      about: 'heaps',
    });
  });
});

describe('ApiQuizSource', () => {
  it('asks for the choice with the scope as a query', async () => {
    const { quizzes, fetcher } = source(
      json(200, { practice: { id: QUIZ, fromNotes: false }, notesMatch: false }),
    );
    expect(await quizzes.choice({ courseUnitId: UNIT, topicId: TOPIC })).toEqual({
      ok: true,
      value: { practice: { id: QUIZ, fromNotes: false }, notesMatch: false },
    });
    const { url, method } = sent(fetcher);
    expect(method).toBe('GET');
    expect(url).toBe(
      `https://api.test/magezi/quizzes/choice?courseUnitId=${UNIT}&topicId=${TOPIC}`,
    );
    expect(fetcher.mock.calls[0][1]?.credentials).toBe('include');
  });

  it('returns no practice quiz when there is none', async () => {
    const { quizzes } = source(json(200, { practice: null, notesMatch: true }));
    expect(await quizzes.choice({ courseUnitId: UNIT })).toEqual({
      ok: true,
      value: { practice: null, notesMatch: true },
    });
  });

  it('does not call the API for a preview unit', async () => {
    const { quizzes, fetcher } = source(json(200, {}));
    expect(await quizzes.choice({ courseUnitId: 'csc-2100' })).toEqual({
      ok: false,
      problem: 'not_found',
    });
    expect(await quizzes.create({ courseUnitId: 'csc-2100' })).toMatchObject({ ok: false });
    expect(await quizzes.get('csc-2100-t4')).toMatchObject({ ok: false, problem: 'not_found' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('creates a quiz, asking for general knowledge only when told', async () => {
    const reply = { quiz: apiQuiz, paidWith: 'free', allowance: { free: { left: 2 } } };
    const first = source(json(201, reply));
    const made = await first.quizzes.create({ courseUnitId: UNIT, topicId: TOPIC });
    expect(made.ok && made.value.id).toBe(QUIZ);
    expect(sent(first.fetcher).body).toEqual({ courseUnitId: UNIT, topicId: TOPIC });

    const second = source(json(201, reply));
    await second.quizzes.create({ courseUnitId: UNIT }, { general: true });
    expect(sent(second.fetcher).body).toEqual({ courseUnitId: UNIT, general: true });
  });

  it('passes on problems with the credits left', async () => {
    const { quizzes } = source(
      json(429, {
        code: 'OUT_OF_CREDITS',
        allowance: { free: { left: 0, perRefill: 3, nextRefillAt: null }, pro: null },
      }),
    );
    const result = await quizzes.create({ courseUnitId: UNIT });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problem).toBe('out_of_credits');
      expect(result.allowance?.free.left).toBe(0);
    }
  });

  it('treats a malformed or unreachable reply as a network problem', async () => {
    expect(await source(json(200, { id: 'nope' })).quizzes.get(QUIZ)).toMatchObject({
      problem: 'network',
    });
    expect(await source(new Error('offline')).quizzes.get(QUIZ)).toMatchObject({
      problem: 'network',
    });
  });

  it('gets, submits, rates and reports', async () => {
    const got = source(json(200, apiQuiz));
    expect((await got.quizzes.get(QUIZ)).ok).toBe(true);

    const submitted = source(json(201, { attemptId: 'a', score: 1, total: 2 }));
    expect(await submitted.quizzes.submit(QUIZ, [1, 0])).toEqual({
      ok: true,
      value: { score: 1, total: 2 },
    });
    expect(sent(submitted.fetcher)).toMatchObject({
      url: `https://api.test/magezi/quizzes/${QUIZ}/attempts`,
      method: 'POST',
      body: { answers: [1, 0] },
    });
    expect(await source(json(201, {})).quizzes.submit(QUIZ, [1])).toMatchObject({ ok: false });

    const rated = source(json(204));
    expect(await rated.quizzes.rate(QUIZ, false)).toEqual({ ok: true, value: null });
    expect(sent(rated.fetcher)).toMatchObject({ method: 'PUT', body: { helpful: false } });

    const reported = source(json(204));
    expect(await reported.quizzes.report(QUIZ, 'unclear', '  q2  ')).toEqual({
      ok: true,
      value: null,
    });
    expect(sent(reported.fetcher).body).toEqual({ reason: 'unclear', note: 'q2' });
    const plain = source(json(204));
    await plain.quizzes.report(QUIZ, 'other', '   ');
    expect(sent(plain.fetcher).body).toEqual({ reason: 'other' });

    expect(
      await source(json(409, { code: 'ALREADY_REPORTED' })).quizzes.report(QUIZ, 'other'),
    ).toMatchObject({ problem: 'already_reported' });
  });
});

describe('createQuizSource', () => {
  it('uses the API in production or API mode, else the preview', () => {
    expect(createQuizSource({ appEnv: 'production' })).toBeInstanceOf(ApiQuizSource);
    expect(createQuizSource({ mode: 'api', apiUrl: 'https://api.test' })).toBeInstanceOf(
      ApiQuizSource,
    );
    expect(createQuizSource({ mode: 'preview' })).toBeInstanceOf(PreviewQuizSource);
  });
});

describe('PreviewQuizSource', () => {
  it('has a practice quiz only for the sample topic', async () => {
    const preview = new PreviewQuizSource();
    expect(await preview.choice({ courseUnitId: 'csc-2100', topicId: 'csc-2100-t4' })).toEqual({
      ok: true,
      value: { practice: { id: 'csc-2100-t4', fromNotes: true }, notesMatch: true },
    });
    expect(await preview.choice({ courseUnitId: 'csc-2100', topicId: 'csc-2100-t1' })).toEqual({
      ok: true,
      value: { practice: null, notesMatch: false },
    });
    expect(await preview.create({ courseUnitId: 'csc-2100', topicId: 'csc-2100-t1' })).toEqual({
      ok: false,
      problem: 'no_notes',
    });
    const general = await preview.create({ courseUnitId: 'csc-2100' }, { general: true });
    expect(general.ok && general.value.fromNotes).toBe(false);
    const fresh = await preview.create({ courseUnitId: 'csc-2100', topicId: 'csc-2100-t4' });
    expect(fresh.ok && fresh.value.fromNotes).toBe(true);
    expect(await preview.submit('csc-2100-t4', [1])).toMatchObject({
      value: { score: 1, total: 5 },
    });
    expect(await preview.rate()).toEqual({ ok: true, value: null });
    expect(await preview.report()).toEqual({ ok: true, value: null });
  });
});
