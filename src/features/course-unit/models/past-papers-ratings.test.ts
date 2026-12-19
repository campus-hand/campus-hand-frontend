import { http, HttpResponse } from 'msw';
import createClient from 'openapi-fetch';
import { describe, expect, it } from 'vitest';
import type { paths } from '@/lib/api/schema';
import { server } from '@/test/msw/server';
import { ApiPastPapersSource, pastPaperFromApi } from './api-past-papers-source';
import { ApiRatingsSource, ratingSummaryFromApi } from './api-ratings-source';
import { PreviewRatingsSource } from './preview-ratings-source';
import { RatingWords } from './ratings';

const API = 'http://api.test';
const UNIT = '4b0c5e0e-1d2f-4a8b-9c3d-2e1f0a9b8c7d';

const paper = (overrides: Record<string, unknown> = {}) => ({
  id: 'p1',
  title: 'Paper 1',
  examYear: 2024,
  examMonth: 12,
  examSitting: 'final',
  hasAnswers: true,
  pageCount: 6,
  topic: null,
  publishedAt: null,
  rating: { average: 4.6, count: 12 },
  ...overrides,
});

describe('past papers from the API', () => {
  it('labels each paper by its exam date and keeps the star average', () => {
    expect(pastPaperFromApi(paper() as never)).toEqual({
      id: 'p1',
      sitting: 'Dec 2024',
      title: 'Paper 1',
      withAnswers: true,
      rating: 4.6,
      ratingCount: 12,
    });
    expect(
      pastPaperFromApi(paper({ examMonth: null, rating: { average: null, count: 0 } }) as never),
    ).toMatchObject({ sitting: '2024', rating: null, ratingCount: 0 });
    expect(pastPaperFromApi(paper({ examYear: null }) as never).sitting).toBe('Undated');
  });

  it('lists a course unit’s papers, none when it is not found, and throws when the API fails', async () => {
    server.use(
      http.get(`${API}/catalogue/course-units/${UNIT}/past-papers`, () =>
        HttpResponse.json({ items: [paper()] }),
      ),
      http.get(`${API}/catalogue/course-units/gone/past-papers`, () =>
        HttpResponse.json({}, { status: 404 }),
      ),
      http.get(`${API}/catalogue/course-units/down/past-papers`, () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    const source = new ApiPastPapersSource(createClient<paths>({ baseUrl: API }));
    expect((await source.forCourseUnit(UNIT)).map((p) => p.sitting)).toEqual(['Dec 2024']);
    expect(await source.forCourseUnit('gone')).toEqual([]);
    await expect(source.forCourseUnit('down')).rejects.toThrow('Past papers API answered 500');
  });
});

describe('ApiRatingsSource', () => {
  it('reads and saves stars with the session cookie', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const source = new ApiRatingsSource(API, async (url, init) => {
      calls.push({ url, init });
      return new Response(
        JSON.stringify({ average: 4, count: 1, mine: { stars: 4, comment: null } }),
        { status: 200 },
      );
    });
    expect(await source.summary('p1')).toEqual({
      ok: true,
      summary: { average: 4, count: 1, mine: { stars: 4, comment: null } },
    });
    await source.rate('p1', 4);
    expect(calls[0]).toMatchObject({
      url: `${API}/resources/p1/rating`,
      init: { method: 'GET', credentials: 'include' },
    });
    expect(calls[1].init).toMatchObject({ method: 'PUT', body: JSON.stringify({ stars: 4 }) });
    expect(new Headers(calls[1].init?.headers).get('content-type')).toBe('application/json');
  });

  it('explains each refusal', async () => {
    const answer = (status: number, body: unknown = {}) =>
      new ApiRatingsSource(API, async () => new Response(JSON.stringify(body), { status })).rate(
        'p1',
        5,
      );
    expect(await answer(401)).toEqual({ ok: false, problem: 'signed_out' });
    expect(await answer(403, { code: 'CONFIRM_ACCOUNT' })).toEqual({
      ok: false,
      problem: 'confirm',
    });
    expect(await answer(403, { code: 'OWN_UPLOAD' })).toEqual({ ok: false, problem: 'own_upload' });
    expect(await answer(404)).toEqual({ ok: false, problem: 'missing' });
    expect(await answer(429)).toEqual({ ok: false, problem: 'too_many' });
    expect(await answer(500)).toEqual({ ok: false, problem: 'network' });
    const offline = new ApiRatingsSource(API, async () => {
      throw new TypeError('offline');
    });
    expect(await offline.summary('p1')).toEqual({ ok: false, problem: 'network' });
  });

  it('reads odd bodies safely', () => {
    expect(ratingSummaryFromApi(null)).toEqual({ average: null, count: 0, mine: null });
    expect(
      ratingSummaryFromApi({ average: 'x', count: 2, mine: { stars: 3, comment: 'ok' } }),
    ).toEqual({ average: null, count: 2, mine: { stars: 3, comment: 'ok' } });
  });
});

describe('PreviewRatingsSource', () => {
  it('starts from the list numbers and adds the person’s stars', async () => {
    const source = new PreviewRatingsSource(new Map([['p1', { average: 4, count: 3 }]]));
    expect(await source.summary('p1')).toEqual({
      ok: true,
      summary: { average: 4, count: 3, mine: null },
    });
    expect(await source.rate('p1', 2)).toEqual({
      ok: true,
      summary: { average: 3.5, count: 4, mine: { stars: 2, comment: null } },
    });
    expect(await source.rate('other', 5)).toEqual({
      ok: true,
      summary: { average: 5, count: 1, mine: { stars: 5, comment: null } },
    });
  });
});

describe('RatingWords', () => {
  it('says averages and stars plainly', () => {
    expect(RatingWords.average(null)).toBe('New');
    expect(RatingWords.average(4.75)).toBe('4.8');
    expect(RatingWords.spoken(null, 0)).toBe('Not rated yet');
    expect(RatingWords.spoken(4.5, 1)).toBe('Rated 4.5 out of 5 by 1 student');
    expect(RatingWords.spoken(4.5, 2)).toBe('Rated 4.5 out of 5 by 2 students');
    expect(RatingWords.stars(1)).toBe('1 star');
    expect(RatingWords.stars(3)).toBe('3 stars');
  });
});
