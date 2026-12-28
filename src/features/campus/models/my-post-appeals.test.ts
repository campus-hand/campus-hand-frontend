import { describe, expect, it, vi } from 'vitest';
import { appealMessageOk, MyPost, MyPostDetail, NO_APPEAL } from './my-post';
import { ApiMyPostsSource, PreviewMyPostsSource } from './my-posts-source';

const base = {
  id: 'p1',
  slug: 'retake',
  title: 'Paying for a retake',
  category: 'fees',
  live: null,
  open: null,
  rejected: { reason: 'spam', note: null, decidedAt: '2026-12-01T10:00:00Z' },
  removedAt: null,
  createdAt: '2026-12-01T09:00:00Z',
};

const content = {
  category: 'Fees' as const,
  title: 'Paying for a retake',
  summary: 'Which bank, which slip and which office.',
  body: [{ kind: 'p' as const, text: 'Get the slip first.' }],
};

function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('MyPost appeals', () => {
  it('reads the appeal state and ignores what it does not know', () => {
    const open = MyPost.fromApi({
      ...base,
      appeal: { canAppeal: false, appeal: { status: 'kept', note: 'Still an ad', decidedAt: 'x' } },
    });
    expect(open?.appeal).toEqual({
      canAppeal: false,
      appeal: { status: 'kept', note: 'Still an ad' },
    });
    expect(
      MyPost.fromApi({ ...base, appeal: { canAppeal: true, appeal: { status: 'odd' } } })?.appeal,
    ).toEqual({ canAppeal: true, appeal: null });
    expect(MyPost.fromApi(base)?.appeal).toEqual(NO_APPEAL);
  });

  it('keeps everything else when the appeal changes', () => {
    const post = MyPost.fromApi(base)!;
    const sent = post.withAppeal({ canAppeal: false, appeal: { status: 'open', note: null } });
    expect(sent.status).toBe('rejected');
    expect(sent.rejected).toEqual(post.rejected);
    expect(sent.appeal.appeal?.status).toBe('open');
  });

  it('asks for 10 to 1000 characters', () => {
    expect(appealMessageOk('   too short ')).toBe(false);
    expect(appealMessageOk('The bank named is the right one.')).toBe(true);
    expect(appealMessageOk('x'.repeat(1001))).toBe(false);
  });
});

describe('Appealing through the API', () => {
  it('sends the trimmed message and reads the API’s refusals', async () => {
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      void init;
      return reply(201, { id: 'a1', status: 'open' });
    });
    const api = new ApiMyPostsSource('https://api', fetcher);
    expect(await api.appeal('p 1', '  The bank is right.  ')).toEqual({ ok: true, value: null });
    expect(fetcher.mock.calls[0][0]).toBe('https://api/me/blog-posts/p%201/appeal');
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      message: 'The bank is right.',
    });

    const cases: [string, string][] = [
      ['NOTHING_TO_APPEAL', 'nothing_to_appeal'],
      ['APPEAL_NOT_OPEN_YET', 'appeal_not_open_yet'],
      ['ALREADY_APPEALED', 'already_appealed'],
      ['APPEAL_WINDOW_CLOSED', 'appeal_closed'],
    ];
    for (const [code, problem] of cases) {
      const refusing = new ApiMyPostsSource('https://api', async () => reply(409, { code }));
      expect(await refusing.appeal('p1', 'The bank is right.')).toEqual({ ok: false, problem });
    }
  });
});

describe('Appealing in the preview', () => {
  it('takes one appeal while the post can be appealed', async () => {
    const appealable = MyPost.fromApi({ ...base, appeal: { canAppeal: true, appeal: null } })!;
    const preview = new PreviewMyPostsSource([new MyPostDetail(appealable, content)]);
    expect(await preview.appeal('p1', 'short')).toEqual({ ok: false, problem: 'invalid' });
    expect(await preview.appeal('p1', 'The bank is the right one.')).toEqual({
      ok: true,
      value: null,
    });
    const after = await preview.get('p1');
    expect(after.ok && after.value.post.appeal).toEqual({
      canAppeal: false,
      appeal: { status: 'open', note: null },
    });
    expect(await preview.appeal('p1', 'The bank is the right one.')).toEqual({
      ok: false,
      problem: 'nothing_to_appeal',
    });
    expect(await preview.appeal('missing', 'The bank is the right one.')).toEqual({
      ok: false,
      problem: 'not_found',
    });
  });
});
