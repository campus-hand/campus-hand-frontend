import { describe, expect, it, vi } from 'vitest';
import { ApiMageziSource, allowanceFromApi, askProblem } from './api-magezi-source';
import { createMageziSource } from './create-magezi-source';
import { PreviewMageziSource } from './preview-magezi-source';

const UNIT = '0b9c6a52-4a0e-4bd6-9a52-1f5b0c3d2e10';
const FILE = '6f1d2c3b-7a8e-4f90-8123-4567890abcde';

const allowance = {
  free: { left: 2, perRefill: 3, nextRefillAt: '2026-12-18T12:00:00.000Z' },
  pro: null,
  guardOn: false,
  canAsk: true,
};

function json(status: number, body: unknown): Response {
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
  return { magezi: new ApiMageziSource('https://api.test', fetcher), fetcher };
}

describe('allowanceFromApi', () => {
  it('reads free credits, the Pro pool and the guard', () => {
    const a = allowanceFromApi({
      free: { left: 0, perRefill: 1, nextRefillAt: '2026-12-18T12:00:00.000Z' },
      pro: { left: 68, total: 70, blockEndsAt: '2026-12-25T09:00:00.000Z' },
      guardOn: true,
    })!;
    expect(a.free).toEqual({
      left: 0,
      perRefill: 1,
      nextRefillAt: new Date('2026-12-18T12:00:00.000Z'),
    });
    expect(a.pro?.left).toBe(68);
    expect(a.pro?.blockEndsAt).toEqual(new Date('2026-12-25T09:00:00.000Z'));
    expect(a.guardOn).toBe(true);
    expect(a.label).toBe('68 of 70 Pro credits left');
  });

  it('copes with missing or odd fields', () => {
    expect(allowanceFromApi(undefined)).toBeNull();
    const a = allowanceFromApi({ free: { left: 'x', nextRefillAt: 'not a date' } })!;
    expect(a.free).toEqual({ left: 0, perRefill: 0, nextRefillAt: null });
    expect(a.pro).toBeNull();
  });
});

describe('askProblem', () => {
  it.each([
    [401, undefined, 'signed_out'],
    [403, 'CONFIRM_ADULT', 'confirm_adult'],
    [403, 'CONFIRM_ACCOUNT', 'confirm_account'],
    [404, 'COURSE_UNIT_NOT_FOUND', 'not_found'],
    [400, undefined, 'not_found'],
    [429, 'OUT_OF_CREDITS', 'out_of_credits'],
    [429, undefined, 'too_many'],
    [503, 'MAGEZI_OFF', 'off'],
    [502, 'MODEL_UNAVAILABLE', 'unavailable'],
    [500, undefined, 'network'],
  ])('%i %s is %s', (status, code, problem) => {
    expect(askProblem(status, code)).toBe(problem);
  });
});

describe('ApiMageziSource', () => {
  it('reads the student’s status with the session cookie', async () => {
    const { magezi, fetcher } = source(
      json(200, {
        available: true,
        confirmedAccount: true,
        adultConfirmed: false,
        trainingConsent: false,
        allowance,
      }),
    );
    const result = await magezi.status();
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.test/magezi/me',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status.adultConfirmed).toBe(false);
    expect(result.status.trainingConsent).toBe(false);
    expect(result.status.allowance.label).toBe('2 of 3 free credits left');
  });

  it('reports a signed-out or unreachable status', async () => {
    expect(await source(json(401, {})).magezi.status()).toEqual({
      ok: false,
      problem: 'signed_out',
    });
    expect(await source(json(500, {})).magezi.status()).toEqual({
      ok: false,
      problem: 'network',
    });
    expect(await source(json(200, {})).magezi.status()).toEqual({
      ok: false,
      problem: 'network',
    });
    expect(await source(new Error('offline')).magezi.status()).toEqual({
      ok: false,
      problem: 'network',
    });
  });

  it('asks about a course unit and returns the answer with the new allowance', async () => {
    const { magezi, fetcher } = source(
      json(200, {
        id: 'x',
        text: 'A **stack** is last in, first out.',
        followUps: ['Give an example', 7, 'Quiz me', 'One more', 'Too many'],
        answeredFrom: 'model',
        paidWith: 'free',
        allowance: { ...allowance, free: { ...allowance.free, left: 1 } },
      }),
    );
    const result = await magezi.ask({
      question: 'What is a stack?',
      scope: 'unit',
      courseUnitId: UNIT,
      courseUnitCode: 'CSC 2100',
    });
    const init = fetcher.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual({
      question: 'What is a stack?',
      scope: 'unit',
      courseUnitId: UNIT,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.answer.text).toContain('**stack**');
    expect(result.answer.followUps).toEqual(['Give an example', 'Quiz me', 'One more']);
    expect(result.allowance?.free.left).toBe(1);
  });

  it('sends the file for a page question and nothing for campus', async () => {
    const page = source(json(200, { text: 'ok', followUps: [], allowance }));
    await page.magezi.ask({ question: 'q', scope: 'page', resourceId: FILE });
    expect(JSON.parse((page.fetcher.mock.calls[0]![1] as RequestInit).body as string)).toEqual({
      question: 'q',
      scope: 'page',
      resourceId: FILE,
    });
    const campus = source(json(200, { text: 'ok', allowance }));
    const result = await campus.magezi.ask({ question: 'q', scope: 'campus' });
    expect(JSON.parse((campus.fetcher.mock.calls[0]![1] as RequestInit).body as string)).toEqual({
      question: 'q',
      scope: 'campus',
    });
    expect(result.ok && result.answer.followUps).toEqual([]);
  });

  it('sends the open page, and reads the sources and whether the answer is from the notes', async () => {
    const OTHER = '7b0c6b8e-0000-4000-8000-0000000000ff';
    const sources = [
      { resourceId: FILE, title: ' Past paper 2024 ', kind: 'past_paper', page: 2 },
      { resourceId: OTHER, title: 'Lecture 4', kind: 'lecture_notes', page: 7 },
      { resourceId: 'not-a-uuid', title: 'Bad id', page: 1 },
      { resourceId: OTHER, title: '', page: 1 },
      { resourceId: OTHER, title: 'Bad page', page: 0 },
    ];
    const notes = source(json(200, { text: 'ok', answeredFrom: 'notes', sources, allowance }));
    const result = await notes.magezi.ask({
      question: 'q',
      scope: 'page',
      resourceId: FILE,
      pageNumber: 3,
    });
    expect(JSON.parse((notes.fetcher.mock.calls[0]![1] as RequestInit).body as string)).toEqual({
      question: 'q',
      scope: 'page',
      resourceId: FILE,
      pageNumber: 3,
    });
    expect(result.ok && result.answer).toEqual({
      text: 'ok',
      followUps: [],
      citations: [
        { title: 'Past paper 2024', page: 2, resourceId: FILE },
        { title: 'Lecture 4', page: 7, resourceId: OTHER },
      ],
    });

    const general = source(
      json(200, { text: 'ok', answeredFrom: 'model', sources: [], allowance }),
    );
    const marked = await general.magezi.ask({
      question: 'q',
      scope: 'page',
      resourceId: FILE,
      pageNumber: 0,
    });
    expect(
      JSON.parse((general.fetcher.mock.calls[0]![1] as RequestInit).body as string),
    ).not.toHaveProperty('pageNumber');
    expect(marked.ok && marked.answer).toEqual({ text: 'ok', followUps: [], notFromNotes: true });
  });

  it('does not call the API for a sample file or unit', async () => {
    const { magezi, fetcher } = source(json(200, {}));
    expect(await magezi.ask({ question: 'q', scope: 'page', resourceId: 'csc-2100-2024' })).toEqual(
      { ok: false, problem: 'not_found', allowance: null },
    );
    expect(await magezi.ask({ question: 'q', scope: 'unit' })).toEqual({
      ok: false,
      problem: 'not_found',
      allowance: null,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('returns the problem and the allowance when out of credits', async () => {
    const out = { ...allowance, free: { ...allowance.free, left: 0 }, canAsk: false };
    const result = await source(
      json(429, { code: 'OUT_OF_CREDITS', message: 'No credits', allowance: out }),
    ).magezi.ask({ question: 'q', scope: 'campus' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problem).toBe('out_of_credits');
    expect(result.allowance?.canAsk).toBe(false);
  });

  it('treats a broken answer or a dropped connection as a network problem', async () => {
    expect(
      await source(json(200, { followUps: [] })).magezi.ask({ question: 'q', scope: 'campus' }),
    ).toEqual({ ok: false, problem: 'network', allowance: null });
    expect(
      await source(new Error('offline')).magezi.ask({ question: 'q', scope: 'campus' }),
    ).toEqual({ ok: false, problem: 'network', allowance: null });
    const noBody = await source(new Response('oops', { status: 502 })).magezi.ask({
      question: 'q',
      scope: 'campus',
    });
    expect(noBody).toEqual({ ok: false, problem: 'unavailable', allowance: null });
  });

  it('confirms 18+ and saves the training switch', async () => {
    const adult = source(json(204, undefined));
    expect(await adult.magezi.confirmAdult()).toEqual({ ok: true });
    expect(adult.fetcher).toHaveBeenCalledWith(
      'https://api.test/magezi/adult',
      expect.objectContaining({ method: 'POST' }),
    );
    const consent = source(json(204, undefined));
    expect(await consent.magezi.setTrainingConsent(false)).toEqual({ ok: true });
    const init = consent.fetcher.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual({ value: false });

    expect(await source(json(401, {})).magezi.confirmAdult()).toEqual({
      ok: false,
      problem: 'signed_out',
    });
    expect(await source(json(500, {})).magezi.setTrainingConsent(true)).toEqual({
      ok: false,
      problem: 'network',
    });
    expect(await source(new Error('offline')).magezi.confirmAdult()).toEqual({
      ok: false,
      problem: 'network',
    });
  });
});

describe('createMageziSource', () => {
  it('asks the API in production or API mode, else the preview', () => {
    expect(createMageziSource({ appEnv: 'production' })).toBeInstanceOf(ApiMageziSource);
    expect(createMageziSource({ mode: 'api', apiUrl: 'https://api.test' }).mode).toBe('api');
    expect(createMageziSource({ mode: 'preview', appEnv: 'staging' })).toBeInstanceOf(
      PreviewMageziSource,
    );
  });
});
