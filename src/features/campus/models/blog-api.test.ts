import { describe, expect, it, vi } from 'vitest';
import { ApiCampusPostSource, postFromApi } from './api-campus-post-source';
import { createCampusPostSource } from './create-campus-post-source';
import {
  ApiPostReportSource,
  createPostReportSource,
  PreviewPostReportSource,
} from './post-report';
import { PreviewCampusPostSource } from './preview-campus-post-source';

const API = 'https://api.test';

const postJson = {
  slug: 'cheapest-lunch-wandegeya',
  institution: { slug: 'mak', name: 'Makerere University', shortName: 'MAK' },
  category: 'food',
  title: 'The cheapest lunch near Wandegeya',
  summary: 'Rolex, beans and a soda behind the stage.',
  readMinutes: 3,
  author: { name: 'Ochieng Paul' },
  publishedAt: '2026-12-19T22:30:00Z',
  updatedAt: '2026-12-19T22:30:00Z',
  checkedAgainst: null,
  body: [
    { kind: 'p', text: 'Order ahead before 12.' },
    { kind: 'steps', items: ['Walk to the stage', 'Order'] },
    { kind: 'video', url: 'x' },
  ],
  wordCount: 182,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('postFromApi', () => {
  it('reads a post in Kampala time and drops blocks it does not know', () => {
    const post = postFromApi(postJson)!;
    expect(post.category).toBe('Food');
    expect(post.publishedOn).toBe('2026-12-20');
    expect(post.minutes).toBe(3);
    expect(post.checkedAgainst).toBeUndefined();
    expect(post.body).toEqual([
      { kind: 'p', text: 'Order ahead before 12.' },
      { kind: 'steps', items: ['Walk to the stage', 'Order'] },
    ]);
  });

  it('skips a post it cannot read', () => {
    expect(postFromApi({ ...postJson, category: 'gossip' })).toBeNull();
    expect(postFromApi(null)).toBeNull();
  });
});

describe('ApiCampusPostSource', () => {
  it('lists the university’s live posts and finds one by slug', async () => {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith('/blog/institutions/mak/posts')
        ? json({ items: [postJson, { slug: '' }], nextBefore: null })
        : url.endsWith('/blog/posts/cheapest-lunch-wandegeya')
          ? json(postJson)
          : json({ code: 'POST_NOT_FOUND' }, 404),
    );
    const source = new ApiCampusPostSource(API, 'mak', fetcher);
    expect((await source.list()).map((p) => p.slug)).toEqual(['cheapest-lunch-wandegeya']);
    expect((await source.find('cheapest-lunch-wandegeya'))?.title).toBe(
      'The cheapest lunch near Wandegeya',
    );
    expect(await source.find('gone')).toBeNull();
  });

  it('shows no posts for a university that is not live, and fails loudly otherwise', async () => {
    expect(await new ApiCampusPostSource(API, 'nope', async () => json({}, 404)).list()).toEqual(
      [],
    );
    await expect(
      new ApiCampusPostSource(API, 'mak', async () => json({}, 500)).list(),
    ).rejects.toThrow('500');
  });

  it('is used on the API catalogue, the sample posts elsewhere', () => {
    expect(createCampusPostSource('mak', 'api')).toBeInstanceOf(ApiCampusPostSource);
    expect(createCampusPostSource('mak', 'preview')).toBeInstanceOf(PreviewCampusPostSource);
  });
});

describe('Post reports', () => {
  it('sends a report with the session cookie, and a note only when there is one', async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const source = new ApiPostReportSource(API, async (url, init) => {
      calls.push([url, init]);
      return json({ id: 'r1', status: 'open' }, 201);
    });
    expect(await source.report('a-post', 'spam', '  ')).toEqual({ ok: true });
    expect(await source.report('a-post', 'other', ' Copied from a site ')).toEqual({ ok: true });
    expect(calls[0]![0]).toBe(`${API}/blog/posts/a-post/reports`);
    expect(calls[0]![1]).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(JSON.parse(String(calls[0]![1]?.body))).toEqual({ reason: 'spam' });
    expect(JSON.parse(String(calls[1]![1]?.body))).toEqual({
      reason: 'other',
      note: 'Copied from a site',
    });
  });

  it('needs a note for something else, and says what went wrong', async () => {
    const answer = (status: number) => new ApiPostReportSource(API, async () => json({}, status));
    expect(await answer(201).report('a', 'other', '')).toEqual({
      ok: false,
      problem: 'needs_note',
    });
    expect(await answer(401).report('a', 'spam', '')).toEqual({ ok: false, problem: 'signed_out' });
    expect(await answer(404).report('a', 'spam', '')).toEqual({ ok: false, problem: 'not_found' });
    expect(await answer(429).report('a', 'spam', '')).toEqual({ ok: false, problem: 'too_many' });
    expect(await answer(500).report('a', 'spam', '')).toEqual({ ok: false, problem: 'network' });
    const offline = new ApiPostReportSource(API, async () => {
      throw new TypeError('offline');
    });
    expect(await offline.report('a', 'spam', '')).toEqual({ ok: false, problem: 'network' });
  });

  it('follows sign-in: the API in production and auth API mode, the preview elsewhere', () => {
    expect(createPostReportSource({ appEnv: 'production' })).toBeInstanceOf(ApiPostReportSource);
    expect(createPostReportSource({ mode: 'api' })).toBeInstanceOf(ApiPostReportSource);
    expect(createPostReportSource({})).toBeInstanceOf(PreviewPostReportSource);
  });
});
