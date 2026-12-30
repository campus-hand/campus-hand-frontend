import { describe, expect, it, vi } from 'vitest';
import { type BotCheck, noBotCheck } from '@/features/auth/models/bot-check';
import {
  ApiUploadSource,
  type FilePut,
  myUploadFromApi,
  uploadBody,
  uploadNameCardFromApi,
} from './api-upload-source';
import { type ClaimStorage, DeviceClaimStore } from './device-claim';
import { EMPTY_PLACEMENT } from './placement';
import { AppealDraft, claimCodeFrom, EMPTY_BOOK, type UploadValues } from './upload';

const API = 'https://api.example';
const ID = '3f9a1c2b-0000-4000-8000-000000000001';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

class MemoryStorage implements ClaimStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

const values: UploadValues = {
  file: { name: 'avl.pdf', sizeBytes: 2048, type: 'application/pdf' },
  placement: {
    ...EMPTY_PLACEMENT,
    institutionSlug: 'uict',
    programmeId: 'prog-1',
    year: 2,
    semester: 1,
    courseUnitId: 'unit-1',
    topicId: 'topic-1',
  },
  kind: 'lecture',
  title: ' AVL rotations ',
  description: '',
  examYear: '',
  examSitting: '',
  bookChoice: 'list',
  book: EMPTY_BOOK,
  guestName: '',
  guestContact: '',
  rightsConfirmed: true,
  showName: false,
};

const file = new Blob(['%PDF-1.4']);

const started = (claim: unknown = null, withFile = true) =>
  json(201, {
    upload: { id: ID, status: 'awaiting_file' },
    file: withFile
      ? {
          uploadUrl: 'https://r2.example/put',
          method: 'PUT',
          headers: { 'Content-Type': 'application/pdf' },
        }
      : null,
    uploadToken: withFile ? 'upload-token' : null,
    claim,
  });

function setup(
  answers: Response[],
  {
    put = (async () => true) as FilePut,
    captcha,
    storage = new MemoryStorage(),
    botCheck = { ...noBotCheck, token: async () => captcha },
  }: { put?: FilePut; captcha?: string; storage?: MemoryStorage; botCheck?: BotCheck } = {},
) {
  const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => {
    const next = answers.shift();
    if (!next) throw new Error('no answer');
    return next;
  });
  const claims = new DeviceClaimStore(storage);
  const source = new ApiUploadSource(API, botCheck, claims, fetcher, put);
  return { source, fetcher, claims, storage };
}

describe('uploadBody', () => {
  it('maps the form to the API', () => {
    expect(uploadBody(values, 'member', file)).toEqual({
      programmeId: 'prog-1',
      courseUnitId: 'unit-1',
      topicId: 'topic-1',
      kind: 'lecture_notes',
      title: 'AVL rotations',
      file: { name: 'avl.pdf', sizeBytes: 2048 },
      rightsConfirmed: true,
      showName: false,
    });
    expect(uploadBody({ ...values, showName: true }, 'member', file).showName).toBe(true);
    // Visitors are never named.
    expect(uploadBody({ ...values, showName: true }, 'guest', file)).not.toHaveProperty('showName');
  });

  it('sends the exam for a past paper and the visitor details for a guest', () => {
    const body = uploadBody(
      {
        ...values,
        kind: 'paper',
        examYear: '2025',
        examSitting: 'Supplementary exam',
        description: ' Answers on page 4 ',
        guestName: ' Okello ',
        guestContact: '0772 123456',
      },
      'guest',
      file,
    );
    expect(body).toMatchObject({
      kind: 'past_paper',
      examYear: 2025,
      examSitting: 'supplementary',
      description: 'Answers on page 4',
      guest: { name: 'Okello', contact: '0772 123456' },
    });
    expect(uploadBody(values, 'guest', file)).not.toHaveProperty('guest');
  });

  it('lists a book without a file', () => {
    const body = uploadBody(
      {
        ...values,
        kind: 'book',
        bookChoice: 'list',
        book: {
          ...EMPTY_BOOK,
          title: 'Algorithms',
          authors: 'Sedgewick',
          editionYear: '4th, 2011',
          places: ['library'],
          shelf: 'Main Library',
        },
      },
      'member',
      null,
    );
    expect(body).toMatchObject({
      kind: 'book',
      title: 'Algorithms',
      book: {
        authors: 'Sedgewick',
        editionYear: '4th, 2011',
        places: ['library'],
        shelf: 'Main Library',
      },
    });
    expect(body).not.toHaveProperty('file');
    expect(body).not.toHaveProperty('book.isbn');
  });
});

describe('ApiUploadSource.send', () => {
  it('sends the details, the file, then says it is finished', async () => {
    const put = vi.fn<FilePut>(async (_url, _headers, _body, onProgress) => {
      onProgress(0.5);
      return true;
    });
    const { source, fetcher } = setup([started(), json(200, { id: ID, status: 'in_review' })], {
      put,
    });
    const seen: number[] = [];
    const result = await source.send(values, 'member', file, (s) => seen.push(s));

    expect(result).toEqual({ ok: true, reference: 'UP-3F9A1C2B', claimCode: null });
    expect(seen).toEqual([0, 0.5, 1]);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(`${API}/uploads`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(init.headers).not.toHaveProperty('x-captcha-response');
    expect(put).toHaveBeenCalledWith(
      'https://r2.example/put',
      { 'Content-Type': 'application/pdf' },
      file,
      expect.any(Function),
    );
    const [doneUrl, doneInit] = fetcher.mock.calls[1];
    expect(doneUrl).toBe(`${API}/uploads/${ID}/finished`);
    expect(doneInit.headers).toMatchObject({ 'x-upload-token': 'upload-token' });
  });

  it('gives visitors a claim, then sends its token with later uploads', async () => {
    const claim = { token: 'device-token', code: 'K7QM-3XPA' };
    const { source, fetcher, claims } = setup([started(claim, false), started(null, false)], {
      captcha: 'human',
    });
    const listing = { ...values, kind: 'book' as const, bookChoice: 'list' as const };

    const first = await source.send(listing, 'guest', null, () => {});
    expect(first).toEqual({ ok: true, reference: 'RL-3F9A1C2B', claimCode: 'K7QM-3XPA' });
    expect(claims.current()).toEqual(claim);
    expect(fetcher.mock.calls[0][1].headers).toMatchObject({ 'x-captcha-response': 'human' });
    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('x-claim-token');

    // The second upload joins the claim: the API sends no new one, the code stays.
    const second = await source.send(listing, 'guest', null, () => {});
    expect(second).toMatchObject({ ok: true, claimCode: 'K7QM-3XPA' });
    expect(fetcher.mock.calls[1][1].headers).toMatchObject({ 'x-claim-token': 'device-token' });
  });

  it("never sends a visitor's upload without a bot-check token", async () => {
    const botCheck: BotCheck = { ...noBotCheck, required: true, token: async () => undefined };
    const { source, fetcher } = setup([], { botCheck });
    const listing = { ...values, kind: 'book' as const, bookChoice: 'list' as const };
    expect(await source.send(listing, 'guest', null, () => {})).toEqual({
      ok: false,
      problem: 'bot_check',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('gets a fresh token and tries once more when the API turns the token down', async () => {
    const tokens = ['used', 'new'];
    const botCheck: BotCheck = { ...noBotCheck, required: true, token: async () => tokens.shift() };
    const { source, fetcher } = setup(
      [json(403, { code: 'BOT_CHECK_FAILED' }), started(null, false)],
      { botCheck },
    );
    const listing = { ...values, kind: 'book' as const, bookChoice: 'list' as const };
    expect(await source.send(listing, 'guest', null, () => {})).toMatchObject({ ok: true });
    expect(fetcher.mock.calls.map(([, init]) => init.headers)).toMatchObject([
      { 'x-captcha-response': 'used' },
      { 'x-captcha-response': 'new' },
    ]);
  });

  it('marks fields the API refused', async () => {
    const { source } = setup([
      json(400, {
        message: 'Invalid request',
        errors: [
          { field: 'title', message: 'give it a title students will recognise' },
          { field: 'book.places', message: 'choose where students can find it' },
          { field: 'mystery', message: 'odd' },
        ],
      }),
    ]);
    const result = await source.send(values, 'member', file, () => {});
    expect(result).toEqual({
      ok: false,
      problem: 'invalid',
      fieldErrors: {
        title: 'Give it a title students will recognise.',
        bookPlaces: 'Choose where students can find it.',
      },
    });
  });

  it.each([
    [json(400, { code: 'PLACEMENT_NOT_FOUND' }), 'courseUnit'],
    [json(400, { code: 'FILE_TYPE_NOT_ALLOWED' }), 'file'],
    [json(400, { code: 'FILE_TOO_LARGE' }), 'file'],
  ])('puts a coded 400 on its field', async (answer, field) => {
    const { source } = setup([answer]);
    const result = await source.send(values, 'member', file, () => {});
    expect(result.ok === false && result.fieldErrors?.[field]).toBeTruthy();
  });

  it.each([
    [403, { code: 'BOT_CHECK_FAILED' }, 'bot_check'],
    [401, {}, 'signed_out'],
    [429, {}, 'too_many'],
    [503, { code: 'UPLOADS_OFF' }, 'uploads_off'],
    [502, { code: 'STORAGE_UNAVAILABLE' }, 'storage'],
    [500, {}, 'network'],
  ])('explains a %i when starting', async (status, body, problem) => {
    const { source } = setup([json(status, body)]);
    expect(await source.send(values, 'member', file, () => {})).toEqual({ ok: false, problem });
  });

  it('stops when the file does not reach storage', async () => {
    const { source, fetcher } = setup([started()], { put: async () => false });
    expect(await source.send(values, 'member', file, () => {})).toEqual({
      ok: false,
      problem: 'storage',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    [422, 'file_mismatch'],
    [410, 'expired'],
    [409, 'network'],
  ])('explains a %i when finishing', async (status, problem) => {
    const { source } = setup([started(), json(status, { code: 'X' })]);
    expect(await source.send(values, 'member', file, () => {})).toEqual({ ok: false, problem });
  });

  it('treats a broken connection or answer as network trouble', async () => {
    const offline = new ApiUploadSource(API, undefined, new DeviceClaimStore(null), async () => {
      throw new TypeError('offline');
    });
    expect(await offline.send(values, 'member', file, () => {})).toEqual({
      ok: false,
      problem: 'network',
    });
    const { source } = setup([json(201, { upload: {} })]);
    expect(await source.send(values, 'member', file, () => {})).toEqual({
      ok: false,
      problem: 'network',
    });
    const noFile = setup([started()]);
    expect(await noFile.source.send(values, 'member', null, () => {})).toEqual({
      ok: false,
      problem: 'network',
    });
    const dropped = setup([started()]);
    dropped.fetcher.mockImplementationOnce(async () => started());
    dropped.fetcher.mockImplementationOnce(async () => {
      throw new TypeError('offline');
    });
    expect(await dropped.source.send(values, 'member', file, () => {})).toEqual({
      ok: false,
      problem: 'network',
    });
  });
});

describe('ApiUploadSource.nameCard', () => {
  it('reads how the name would show and the last choice', async () => {
    const { source, fetcher } = setup([
      json(200, {
        name: 'Sarah N.',
        programme: 'Bachelor of Science in Computer Science',
        yearOfStudy: 2,
        showName: true,
      }),
    ]);
    expect(await source.nameCard()).toEqual({
      name: 'Sarah N.',
      programme: 'Bachelor of Science in Computer Science',
      yearOfStudy: 2,
      showName: true,
    });
    expect(fetcher.mock.calls[0][0]).toBe(`${API}/me/upload-name`);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ credentials: 'include' });
  });

  it('gives null when signed out, offline or not understood', async () => {
    expect(await setup([json(401, {})]).source.nameCard()).toBeNull();
    expect(await setup([]).source.nameCard()).toBeNull();
    expect(uploadNameCardFromApi(null)).toBeNull();
    expect(uploadNameCardFromApi({ name: 3 })).toEqual({
      name: null,
      programme: null,
      yearOfStudy: null,
      showName: false,
    });
  });
});

describe('ApiUploadSource.myUploads', () => {
  it('lists the API uploads with their status and notes', async () => {
    const { source } = setup([
      json(200, {
        items: [
          {
            id: 'a',
            title: 'Deadlocks',
            status: 'changes_requested',
            statusReason: 'blurry',
            statusNote: 'Page 4 is too blurry.',
            courseUnit: { id: 'u', code: 'CSC 2104', title: 'OS' },
            createdAt: '2026-12-03T09:00:00.000Z',
          },
          {
            id: 'b',
            title: 'Trees',
            status: 'refused',
            statusReason: 'FILE_TYPE_MISMATCH',
            statusNote: null,
            courseUnit: { id: 'u', code: 'CSC 2100', title: 'DSA' },
            createdAt: 'not a date',
          },
          { nonsense: true },
        ],
      }),
    ]);
    expect(await source.myUploads()).toEqual([
      {
        id: 'a',
        title: 'Deadlocks',
        detail: 'CSC 2104, sent 3 Dec',
        status: 'changes',
        moderatorNote: 'Page 4 is too blurry.',
      },
      {
        id: 'b',
        title: 'Trees',
        detail: 'CSC 2100',
        status: 'refused',
        moderatorNote: 'The file is not the type its name says. Upload it again.',
      },
    ]);
  });

  it('is null when signed out or offline, and empty for an odd answer', async () => {
    expect(await setup([json(401, {})]).source.myUploads()).toBeNull();
    expect(await setup([]).source.myUploads()).toBeNull();
    expect(await setup([json(200, {})]).source.myUploads()).toEqual([]);
  });

  it('words every status', () => {
    const base = { id: 'x', title: 'T', courseUnit: { code: 'C' } };
    expect(myUploadFromApi({ ...base, status: 'expired' })).toMatchObject({
      status: 'expired',
      moderatorNote: expect.stringMatching(/never arrived/),
    });
    expect(myUploadFromApi({ ...base, status: 'refused', statusReason: 'NEW' })).toMatchObject({
      moderatorNote: 'The file did not pass the checks.',
    });
    expect(myUploadFromApi({ ...base, status: 'awaiting_file' })?.status).toBe('sending');
    expect(myUploadFromApi({ ...base, status: 'something_new' })?.status).toBe('review');
    expect(myUploadFromApi({ ...base, status: 'live' })).not.toHaveProperty('moderatorNote');
    expect(myUploadFromApi(null)).toBeNull();
  });
});

describe('appeals', () => {
  it('reads whether an upload can be appealed and the answer', () => {
    const base = { id: 'a', title: 'Trees', status: 'rejected' };
    expect(myUploadFromApi({ ...base, canAppeal: true, appeal: null })).toMatchObject({
      canAppeal: true,
    });
    expect(
      myUploadFromApi({
        ...base,
        canAppeal: false,
        appeal: { status: 'reversed', note: 'Your notes are your own.', decidedAt: 'x' },
      }),
    ).toMatchObject({ appeal: { status: 'reversed', note: 'Your notes are your own.' } });
    const open = myUploadFromApi({ ...base, appeal: { status: 'open', note: null } });
    expect(open?.appeal).toEqual({ status: 'open' });
    expect(open).not.toHaveProperty('canAppeal');
    expect(myUploadFromApi({ ...base, appeal: { status: 'odd' } })).not.toHaveProperty('appeal');
  });

  it('sends the appeal and explains refusals', async () => {
    const { source, fetcher } = setup([
      json(201, { id: 'p', status: 'open' }),
      json(409, { code: 'ALREADY_APPEALED' }),
      json(409, { code: 'APPEAL_WINDOW_CLOSED' }),
      json(404, {}),
      json(401, {}),
      json(500, {}),
    ]);
    expect(await source.appeal('a b', 'Please look again.')).toEqual({ ok: true });
    expect(fetcher.mock.calls[0][0]).toBe(`${API}/me/uploads/a%20b/appeal`);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toEqual({
      message: 'Please look again.',
    });
    for (const problem of ['already', 'closed', 'not_found', 'signed_out', 'network']) {
      expect(await source.appeal('a', 'Please look again.')).toEqual({ ok: false, problem });
    }
    expect(await source.appeal('a', 'Please look again.')).toEqual({
      ok: false,
      problem: 'network',
    });
  });

  it('needs a sentence, and not an essay', () => {
    expect(new AppealDraft('  too short ').problem).toMatch(/sentence or two/);
    expect(new AppealDraft('x'.repeat(1001)).problem).toMatch(/under 1000/);
    const ok = new AppealDraft('  These are my own notes.  ');
    expect(ok.problem).toBeNull();
    expect(ok.message).toBe('These are my own notes.');
  });
});

describe('ApiUploadSource.claim', () => {
  it('sends the code or token and reports how many moved', async () => {
    const { source, fetcher } = setup([json(200, { claimed: 2 }), json(200, {})]);
    expect(await source.claim({ code: 'K7QM-3XPA' })).toEqual({ ok: true, claimed: 2 });
    expect(fetcher.mock.calls[0][0]).toBe(`${API}/me/uploads/claim`);
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toEqual({ claimCode: 'K7QM-3XPA' });
    expect(await source.claim({ token: 't' })).toEqual({ ok: true, claimed: 0 });
  });

  it.each([
    [404, 'not_found'],
    [400, 'not_found'],
    [401, 'signed_out'],
    [429, 'too_many'],
    [500, 'network'],
  ])('explains a %i', async (status, problem) => {
    expect(await setup([json(status, {})]).source.claim({ code: 'X' })).toEqual({
      ok: false,
      problem,
    });
  });

  it('reports a dropped connection', async () => {
    expect(await setup([]).source.claim({ code: 'X' })).toEqual({ ok: false, problem: 'network' });
  });
});

describe('DeviceClaimStore', () => {
  it('keeps, reads and forgets the device claim', () => {
    const storage = new MemoryStorage();
    const store = new DeviceClaimStore(storage);
    expect(store.current()).toBeNull();
    store.save({ token: 't', code: 'K7QM-3XPA' });
    expect(new DeviceClaimStore(storage).current()).toEqual({ token: 't', code: 'K7QM-3XPA' });
    store.clear();
    expect(store.current()).toBeNull();
    storage.setItem(DeviceClaimStore.KEY, '{broken');
    expect(store.current()).toBeNull();
    storage.setItem(DeviceClaimStore.KEY, '{"token":1}');
    expect(store.current()).toBeNull();
  });

  it('never throws when storage refuses', () => {
    const refusing: ClaimStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const store = new DeviceClaimStore(refusing);
    expect(() => store.save({ token: 't', code: 'c' })).not.toThrow();
    expect(store.current()).toBeNull();
    expect(() => store.clear()).not.toThrow();
    expect(new DeviceClaimStore(null).current()).toBeNull();
    expect(DeviceClaimStore.forBrowser().current()).toBeNull();
  });

  it('moves the device uploads once signed in, keeping the claim when it should try again', async () => {
    const storage = new MemoryStorage();
    const store = new DeviceClaimStore(storage);
    const claim = vi.fn();
    expect(await store.moveInto({ claim })).toBeNull();
    expect(claim).not.toHaveBeenCalled();

    store.save({ token: 't', code: 'c' });
    claim.mockResolvedValueOnce({ ok: false, problem: 'signed_out' });
    expect(await store.moveInto({ claim })).toBeNull();
    expect(store.current()).not.toBeNull();

    claim.mockResolvedValueOnce({ ok: true, claimed: 3 });
    expect(await store.moveInto({ claim })).toBe(3);
    expect(claim).toHaveBeenLastCalledWith({ token: 't' });
    expect(store.current()).toBeNull();

    store.save({ token: 't', code: 'c' });
    claim.mockResolvedValueOnce({ ok: false, problem: 'not_found' });
    expect(await store.moveInto({ claim })).toBeNull();
    expect(store.current()).toBeNull();
  });
});

describe('claimCodeFrom', () => {
  it('tidies what was typed', () => {
    expect(claimCodeFrom(' k7qm 3xpa ')).toBe('K7QM-3XPA');
    expect(claimCodeFrom('K7QM-3XP')).toBeNull();
  });
});
