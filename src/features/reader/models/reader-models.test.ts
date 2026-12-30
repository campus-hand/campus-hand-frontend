import { http, HttpResponse } from 'msw';
import createClient from 'openapi-fetch';
import { describe, expect, it } from 'vitest';
import type { paths } from '@/lib/api/schema';
import { server } from '@/test/msw/server';
import { ApiReaderPagesSource, readerPagesFromApi } from './api-reader-pages-source';
import { ApiResourceSource, readerResourceFromApi } from './api-resource-source';
import { createReaderPagesSource } from './create-reader-pages-source';
import { createResourceSource } from './create-reader-sources';
import { PreviewReaderPagesSource, PreviewResourceSource } from './preview-resource-source';
import { PagesNotices, type ReaderPagesResult } from './reader-pages';

const API = 'http://api.test';
const ID = '6f1c1f3a-3c1e-4f6e-9d43-0d0f6a3f1a11';

const item = (overrides: Record<string, unknown> = {}) => ({
  id: ID,
  kind: 'past_paper',
  title: 'Paper 1',
  description: null,
  courseUnit: { id: 'cu-1', code: 'CSC 2100', title: 'Data Structures and Algorithms' },
  examYear: 2024,
  examMonth: 12,
  examSitting: 'final',
  hasAnswers: true,
  pageCount: 6,
  topic: null,
  publishedAt: '2026-12-01T10:00:00.000Z',
  rating: { average: 4.5, count: 2 },
  sharedBy: { label: 'student', name: null, programme: null, yearOfStudy: null },
  ...overrides,
});

const respond =
  (status: number, body: unknown = {}) =>
  async () =>
    new Response(JSON.stringify(body), { status });

describe('readerResourceFromApi', () => {
  it('turns a past paper into the reader header', () => {
    expect(readerResourceFromApi(item() as never)).toEqual({
      id: ID,
      title: 'Past paper, Paper 1',
      kind: 'paper',
      courseUnitCode: 'CSC 2100',
      courseUnitTitle: 'Data Structures and Algorithms',
      when: 'December 2024',
      sizeLabel: null,
      stamp: 'DEC 2024',
      startPage: 0,
      pageCount: 6,
      suggestions: ['Explain this question', 'Give me a hint', 'Explain more simply'],
      sharedBy: 'Shared by a student',
    });
    // Named when the uploader chose to show their name.
    expect(
      readerResourceFromApi(
        item({
          sharedBy: {
            label: 'student',
            name: 'Sarah N.',
            programme: 'Bachelor of Science in Computer Science',
            yearOfStudy: 2,
          },
        }) as never,
      ).sharedBy,
    ).toBe('Shared by Sarah N., BSc Computer Science, Year 2');
  });

  it('uses the topic for notes, and a kind stamp without an exam date', () => {
    const notes = readerResourceFromApi(
      item({
        kind: 'lecture_notes',
        title: 'Lecture 5',
        topic: { id: 't', title: 'Trees', position: 4 },
        pageCount: null,
      }) as never,
    );
    expect(notes).toMatchObject({
      title: 'Lecture 5',
      kind: 'lecture',
      when: 'Trees',
      stamp: 'NOTES',
      pageCount: null,
      suggestions: ['Explain this page', 'Explain more simply'],
    });
    const undated = readerResourceFromApi(item({ examYear: null }) as never);
    expect(undated).toMatchObject({ when: '', stamp: 'PAPER' });
    expect(readerResourceFromApi(item({ kind: 'something_new' }) as never).kind).toBe('daily');
  });
});

describe('ApiResourceSource', () => {
  const source = () => new ApiResourceSource(createClient<paths>({ baseUrl: API }));

  it('finds a live item, and null when it is missing or the id is bad', async () => {
    server.use(
      http.get(`${API}/resources/${ID}`, () => HttpResponse.json(item())),
      http.get(`${API}/resources/missing`, () => HttpResponse.json({}, { status: 404 })),
      http.get(`${API}/resources/bad`, () => HttpResponse.json({}, { status: 400 })),
      http.get(`${API}/resources/down`, () => HttpResponse.json({}, { status: 500 })),
    );
    expect((await source().find(ID))?.title).toBe('Past paper, Paper 1');
    expect(await source().find('missing')).toBeNull();
    expect(await source().find('bad')).toBeNull();
    await expect(source().find('down')).rejects.toThrow('Resource API answered 500');
  });
});

describe('readerPagesFromApi', () => {
  it('reads ready pages in page order, with the link expiry', () => {
    const result = readerPagesFromApi({
      status: 'ready',
      pageCount: 2,
      expiresAt: '2026-12-20T10:30:00.000Z',
      pages: [
        { number: 2, width: 1000, height: 1415, url: 'https://r2.test/2.webp' },
        { number: 1, width: 1000, height: 1415, url: 'https://r2.test/1.webp' },
        { number: 3, width: 0, height: 1415, url: 'https://r2.test/3.webp' },
      ],
    });
    expect(result).toEqual({
      status: 'ready',
      expiresAt: new Date('2026-12-20T10:30:00.000Z'),
      pages: [
        { kind: 'image', number: 1, width: 1000, height: 1415, url: 'https://r2.test/1.webp' },
        { kind: 'image', number: 2, width: 1000, height: 1415, url: 'https://r2.test/2.webp' },
      ],
    });
  });

  it('reads processing and unavailable, and treats nonsense as a problem', () => {
    expect(readerPagesFromApi({ status: 'processing' })).toEqual({ status: 'processing' });
    expect(readerPagesFromApi({ status: 'unavailable', reason: 'no_file' })).toEqual({
      status: 'unavailable',
      reason: 'no_file',
    });
    expect(readerPagesFromApi({ status: 'unavailable', reason: 'odd' })).toEqual({
      status: 'unavailable',
      reason: 'unreadable',
    });
    expect(readerPagesFromApi({ status: 'ready', pages: [] })).toEqual({
      status: 'unavailable',
      reason: 'unreadable',
    });
    expect(
      readerPagesFromApi({
        status: 'ready',
        pages: [{ number: 1, width: 9, height: 9, url: 'u' }],
        expiresAt: 'nope',
      }),
    ).toMatchObject({ expiresAt: null });
    expect(readerPagesFromApi(null)).toEqual({ status: 'problem', problem: 'network' });
  });
});

describe('ApiReaderPagesSource', () => {
  it('asks for the pages with the session cookie', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const source = new ApiReaderPagesSource(API, async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ status: 'processing' }), { status: 200 });
    });
    expect(await source.load('a b')).toEqual({ status: 'processing' });
    expect(calls[0].url).toBe(`${API}/resources/a%20b/pages`);
    expect(calls[0].init).toMatchObject({ credentials: 'include', cache: 'no-store' });
  });

  it('turns each refusal into a problem the reader can explain', async () => {
    const problem = async (status: number) =>
      (await new ApiReaderPagesSource(API, respond(status)).load(ID)) as ReaderPagesResult;
    expect(await problem(401)).toEqual({ status: 'problem', problem: 'signed_out' });
    expect(await problem(403)).toEqual({ status: 'problem', problem: 'confirm' });
    expect(await problem(404)).toEqual({ status: 'problem', problem: 'missing' });
    expect(await problem(400)).toEqual({ status: 'problem', problem: 'missing' });
    expect(await problem(503)).toEqual({ status: 'problem', problem: 'files_off' });
    expect(await problem(502)).toEqual({ status: 'problem', problem: 'files_off' });
    expect(await problem(500)).toEqual({ status: 'problem', problem: 'network' });
    const offline = new ApiReaderPagesSource(API, async () => {
      throw new TypeError('offline');
    });
    expect(await offline.load(ID)).toEqual({ status: 'problem', problem: 'network' });
  });
});

describe('preview sources', () => {
  it('give the sample details without pages, and the pages separately', async () => {
    const details = await new PreviewResourceSource().find('pp1');
    expect(details).toMatchObject({ id: 'pp1', pageCount: 6 });
    expect(details).not.toHaveProperty('pages');
    const pages = await new PreviewReaderPagesSource().load('pp1');
    expect(pages.status === 'ready' && pages.pages).toHaveLength(6);
    expect(await new PreviewReaderPagesSource().load('nope')).toEqual({
      status: 'problem',
      problem: 'missing',
    });
  });

  it('are picked by mode', () => {
    expect(createResourceSource('preview')).toBeInstanceOf(PreviewResourceSource);
    expect(createResourceSource('api')).toBeInstanceOf(ApiResourceSource);
    expect(createReaderPagesSource('preview')).toBeInstanceOf(PreviewReaderPagesSource);
    expect(createReaderPagesSource('api', API)).toBeInstanceOf(ApiReaderPagesSource);
  });
});

describe('PagesNotices', () => {
  it('uses the owner’s gate copy for an unconfirmed account', () => {
    expect(PagesNotices.for({ status: 'problem', problem: 'confirm' }, 'paper')).toMatchObject({
      title: 'Verify as a student to open past papers',
      action: 'confirm',
      tone: 'locked',
    });
    expect(PagesNotices.for({ status: 'problem', problem: 'confirm' }, 'lecture').title).toBe(
      'Verify as a student to open notes',
    );
  });

  it('has words and an action for every other state', () => {
    const states: Exclude<ReaderPagesResult, { status: 'ready' }>[] = [
      { status: 'processing' },
      { status: 'unavailable', reason: 'not_supported_yet' },
      { status: 'unavailable', reason: 'unreadable' },
      { status: 'unavailable', reason: 'no_file' },
      { status: 'problem', problem: 'signed_out' },
      { status: 'problem', problem: 'missing' },
      { status: 'problem', problem: 'files_off' },
      { status: 'problem', problem: 'network' },
    ];
    const notices = states.map((s) => PagesNotices.for(s, 'paper'));
    expect(notices.map((n) => n.action)).toEqual([
      'retry',
      'back',
      'back',
      'back',
      'log_in',
      'back',
      'retry',
      'retry',
    ]);
    expect(notices[0].tone).toBe('waiting');
    expect(new Set(notices.map((n) => n.title)).size).toBe(states.length);
  });
});
