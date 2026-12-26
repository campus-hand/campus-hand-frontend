import { describe, expect, it, vi } from 'vitest';
import { MyPost, MyPostDetail, PostDraft, reasonLabel } from './my-post';
import { ApiMyPostsSource, createMyPostsSource, PreviewMyPostsSource } from './my-posts-source';

const base = {
  id: 'p1',
  slug: 'cheap-lunch',
  title: 'Cheap lunch near Wandegeya',
  category: 'food',
  live: null,
  open: null,
  rejected: null,
  removedAt: null,
  removedReason: null,
  removedNote: null,
  createdAt: '2026-12-01T10:00:00Z',
};

const open = (
  status: string,
  statusReason: string | null = null,
  statusNote: string | null = null,
) => ({
  number: 1,
  status,
  statusReason,
  statusNote,
  submittedAt: null,
  updatedAt: '2026-12-01T10:00:00Z',
});

const live = { publishedAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z' };

const content = {
  category: 'food',
  title: 'Cheap lunch near Wandegeya',
  summary: 'Where to eat well for under UGX 5,000 a plate.',
  body: [
    { kind: 'p', text: 'Start at the market.' },
    { kind: 'steps', items: ['Walk', 'Eat', 7] },
    { kind: 'video', url: 'x' },
  ],
};

function post(over: Record<string, unknown>): MyPost {
  const p = MyPost.fromApi({ ...base, ...over });
  if (!p) throw new Error('bad post');
  return p;
}

describe('MyPost', () => {
  it('reads a draft and lets the author edit, send or delete it', () => {
    const p = post({ open: open('draft') });
    expect(p.category).toBe('Food');
    expect(p.status).toBe('draft');
    expect(p.canEdit && p.canSubmit && p.canDelete).toBe(true);
    expect(p.canDiscardChanges).toBe(false);
    expect(p.moderatorWord).toBeNull();
  });

  it('locks a post a moderator is checking', () => {
    const p = post({ open: open('in_review') });
    expect(p.status).toBe('in_review');
    expect(p.canEdit || p.canSubmit || p.canDelete).toBe(false);
  });

  it('shows the moderator’s reason when changes are asked for', () => {
    const p = post({ open: open('changes_requested', 'unclear', 'Add prices') });
    expect(p.status).toBe('changes_requested');
    expect(p.moderatorWord).toEqual({ reason: 'unclear', note: 'Add prices' });
    expect(p.canSubmit).toBe(true);
  });

  it('closes a rejected post that never went live', () => {
    const p = post({ rejected: { reason: 'spam', note: null, decidedAt: 'x' } });
    expect(p.status).toBe('rejected');
    expect(p.canEdit).toBe(false);
    expect(p.canDelete).toBe(true);
    expect(p.moderatorWord?.reason).toBe('spam');
  });

  it('keeps a live post editable, with changes that can be discarded', () => {
    const p = post({ live, open: open('draft') });
    expect(p.status).toBe('live');
    expect(p.hasPendingEdit).toBe(true);
    expect(p.canDelete).toBe(false);
    expect(p.canDiscardChanges).toBe(true);
    const turnedDown = post({ live, rejected: { reason: 'misleading', note: null } });
    expect(turnedDown.moderatorWord?.reason).toBe('misleading');
    expect(turnedDown.canEdit).toBe(true);
  });

  it('shows a taken-down post with the staff reason and nothing to do', () => {
    const p = post({ live, removedAt: 'x', removedReason: 'personal-data', removedNote: 'Phone' });
    expect(p.status).toBe('removed');
    expect(p.isLive).toBe(false);
    expect(p.moderatorWord).toEqual({ reason: 'personal-data', note: 'Phone' });
    expect(p.canEdit || p.canDelete || p.canDiscardChanges).toBe(false);
  });

  it('rejects answers that are not posts', () => {
    expect(MyPost.fromApi(null)).toBeNull();
    expect(MyPost.fromApi({ id: 1 })).toBeNull();
    expect(MyPostDetail.fromApi({ ...base })).toBeNull();
  });

  it('reads the text to edit and drops blocks it does not know', () => {
    const d = MyPostDetail.fromApi({ ...base, content });
    expect(d?.content.body).toEqual([
      { kind: 'p', text: 'Start at the market.' },
      { kind: 'steps', items: ['Walk', 'Eat'] },
    ]);
  });

  it('explains reason keys, with a fallback for new ones', () => {
    expect(reasonLabel('spam')).toMatch(/ad or spam/);
    expect(reasonLabel('new-rule')).toMatch(/campus blog rules/);
    expect(reasonLabel(null)).toBeNull();
  });
});

describe('PostDraft', () => {
  it('asks for a title, summary and some text', () => {
    const draft = PostDraft.empty();
    expect(Object.keys(draft.problems()).sort()).toEqual(['body', 'summary', 'title']);
    expect(draft.canSend).toBe(false);
  });

  it('edits blocks and sends only the ones with text', () => {
    let d = PostDraft.empty('Fees').with({
      title: 'Paying for a retake',
      summary: 'How to pay for a retake without queueing twice.',
    });
    d = d.replaceBlock(0, { kind: 'p', text: '  Go to the bank first. ' });
    d = d.addBlock('steps').addBlock('h').addBlock('tip');
    d = d.replaceBlock(1, { kind: 'steps', items: ['Get a slip', ' '] });
    d = d.moveBlock(1, -1).moveBlock(0, -1).moveBlock(3, 1);
    d = d.removeBlock(2);
    expect(d.canSend).toBe(true);
    expect(d.sendable.body).toEqual([
      { kind: 'steps', items: ['Get a slip'] },
      { kind: 'p', text: 'Go to the bank first.' },
    ]);
  });

  it('flags a block over its limit', () => {
    const d = new PostDraft({
      category: 'Food',
      title: 'Long heading here',
      summary: 'A summary that is long enough.',
      body: [{ kind: 'h', text: 'x'.repeat(121) }],
    });
    expect(d.problems().body).toMatch(/headings/);
    const tip = d.replaceBlock(0, { kind: 'tip', text: 'x'.repeat(601) });
    expect(tip.problems().body).toMatch(/tips/);
    const p = d.replaceBlock(0, { kind: 'p', text: 'x'.repeat(3001) });
    expect(p.problems().body).toMatch(/paragraphs/);
    const steps = d.replaceBlock(0, { kind: 'steps', items: Array(21).fill('a') });
    expect(steps.problems().body).toMatch(/steps/);
  });

  it('stops at the block limit', () => {
    let d = PostDraft.empty();
    for (let i = 0; i < 90; i++) d = d.addBlock('p');
    expect(d.content.body).toHaveLength(80);
  });
});

function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('ApiMyPostsSource', () => {
  const sendable = {
    category: 'Food' as const,
    title: 'Cheap lunch',
    summary: 'Where to eat cheaply.',
    body: [{ kind: 'p' as const, text: 'Hi' }],
  };

  it('lists the student’s posts with the session cookie', async () => {
    const fetcher = vi.fn(async () => reply(200, { items: [base, { bad: true }] }));
    const result = await new ApiMyPostsSource('https://api', fetcher).list();
    expect(result.ok && result.value.map((p) => p.id)).toEqual(['p1']);
    expect(fetcher).toHaveBeenCalledWith(
      'https://api/me/blog-posts',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('creates at the institution and sends straight away when asked', async () => {
    const fetcher = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
      reply(201, { ...base, open: open('in_review'), content }),
    );
    const result = await new ApiMyPostsSource('https://api', fetcher).create(
      'makerere',
      sendable,
      true,
    );
    expect(result.ok && result.value.post.status).toBe('in_review');
    const init = fetcher.mock.calls[0][1];
    expect(JSON.parse(String(init?.body))).toEqual({
      institutionSlug: 'makerere',
      category: 'food',
      title: 'Cheap lunch',
      summary: 'Where to eat cheaply.',
      body: [{ kind: 'p', text: 'Hi' }],
      submit: true,
    });
  });

  it('updates without the institution, submits and deletes', async () => {
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'DELETE' ? reply(204) : reply(200, { ...base, content }),
    );
    const api = new ApiMyPostsSource('https://api', fetcher);
    await api.update('p 1', sendable, false);
    expect(fetcher.mock.calls[0][0]).toBe('https://api/me/blog-posts/p%201');
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).not.toHaveProperty(
      'institutionSlug',
    );
    expect((await api.submit('p1')).ok).toBe(true);
    expect(fetcher.mock.calls[1][0]).toBe('https://api/me/blog-posts/p1/submit');
    expect(await api.remove('p1')).toEqual({ ok: true, value: null });
    expect((await api.get('p1')).ok).toBe(true);
  });

  it('turns API errors into problems a student can act on', async () => {
    const cases: [Response, string][] = [
      [reply(403, { code: 'CONFIRM_ACCOUNT' }), 'confirm_account'],
      [reply(409, { code: 'IN_REVIEW' }), 'in_review'],
      [reply(409, { code: 'POST_REMOVED' }), 'closed'],
      [reply(409, { code: 'TOO_MANY_OPEN' }), 'too_many_open'],
      [reply(401), 'signed_out'],
      [reply(403), 'confirm_account'],
      [reply(404), 'not_found'],
      [reply(429), 'too_many'],
      [reply(400, { message: 'x' }), 'invalid'],
      [reply(500), 'network'],
      [new Response('not json', { status: 502 }), 'network'],
    ];
    for (const [response, problem] of cases) {
      const api = new ApiMyPostsSource('https://api', async () => response);
      expect(await api.list()).toEqual({ ok: false, problem });
    }
    const down = new ApiMyPostsSource('https://api', async () => {
      throw new Error('offline');
    });
    expect(await down.get('p1')).toEqual({ ok: false, problem: 'network' });
    const odd = new ApiMyPostsSource('https://api', async () => reply(200, { nope: 1 }));
    expect(await odd.list()).toEqual({ ok: false, problem: 'network' });
  });
});

describe('PreviewMyPostsSource', () => {
  const c = {
    category: 'Fees' as const,
    title: 'Paying fees',
    summary: 'How to pay fees on time.',
    body: [{ kind: 'p' as const, text: 'Pay early.' }],
  };

  it('saves, sends and deletes drafts in memory', async () => {
    const preview = new PreviewMyPostsSource();
    const made = await preview.create('makerere', c, false);
    if (!made.ok) throw new Error('not saved');
    const id = made.value.post.id;
    expect((await preview.list()).ok).toBe(true);
    expect((await preview.update(id, { ...c, title: 'Paying fees early' }, false)).ok).toBe(true);
    const sent = await preview.submit(id);
    expect(sent.ok && sent.value.post.status).toBe('in_review');
    expect(await preview.update(id, c, false)).toEqual({ ok: false, problem: 'in_review' });
    expect(await preview.submit(id)).toEqual({ ok: false, problem: 'nothing_to_submit' });
    expect(await preview.remove(id)).toEqual({ ok: false, problem: 'in_review' });
    expect(await preview.get('missing')).toEqual({ ok: false, problem: 'not_found' });
    expect(await preview.update('missing', c, false)).toEqual({ ok: false, problem: 'not_found' });
    expect(await preview.submit('missing')).toEqual({ ok: false, problem: 'not_found' });
    expect(await preview.remove('missing')).toEqual({ ok: false, problem: 'not_found' });
  });

  it('keeps a live post when its changes are discarded', async () => {
    const livePost = new MyPostDetail(post({ live, open: open('draft') }), {
      ...c,
      body: [...c.body],
    });
    const closed = new MyPostDetail(post({ id: 'p2', rejected: { reason: 'spam' } }), c);
    const preview = new PreviewMyPostsSource([livePost, closed]);
    expect(await preview.remove('p1')).toEqual({ ok: true, value: null });
    const kept = await preview.get('p1');
    expect(kept.ok && kept.value.post.open).toBeNull();
    expect(await preview.update('p2', c, false)).toEqual({ ok: false, problem: 'closed' });
    expect(await preview.remove('p2')).toEqual({ ok: true, value: null });
    expect(await preview.get('p2')).toEqual({ ok: false, problem: 'not_found' });
  });

  it('uses the API in production and one preview store elsewhere', () => {
    expect(createMyPostsSource({ appEnv: 'production' })).toBeInstanceOf(ApiMyPostsSource);
    expect(createMyPostsSource({ mode: 'api', apiUrl: 'https://api' })).toBeInstanceOf(
      ApiMyPostsSource,
    );
    const a = createMyPostsSource({});
    expect(a).toBeInstanceOf(PreviewMyPostsSource);
    expect(createMyPostsSource({})).toBe(a);
  });
});
