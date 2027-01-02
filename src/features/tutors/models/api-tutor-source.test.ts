import { describe, expect, it } from 'vitest';
import { ApiTutorSource } from './api-tutor-source';

const API = 'http://api.test';

interface Call {
  url: string;
  method: string;
  body: unknown;
  credentials?: RequestCredentials;
}

/** A fake fetch: answers by "METHOD path", and records every call. */
function fakeApi(answers: Record<string, () => Response>) {
  const calls: Call[] = [];
  const fetcher = async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = url.startsWith(API) ? url.slice(API.length) : url;
    calls.push({
      url: path,
      method,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body,
      credentials: init?.credentials,
    });
    const answer = answers[`${method} ${path}`];
    if (!answer) throw new Error(`unexpected ${method} ${path}`);
    return answer();
  };
  return { source: new ApiTutorSource(API, fetcher), calls };
}

const json =
  (body: unknown, status = 200) =>
  () =>
    Response.json(body, { status });

const tutor = {
  id: 't1',
  name: 'Okello Brian',
  kind: 'student',
  programme: { name: 'BSc CS', yearOfStudy: 3 },
  check: 'results_slip',
  units: [{ id: 'u1', code: 'CSC 2100', title: 'DS', grade: 'A' }],
  bio: '',
  teachingModes: ['online'],
  weeklyHours: [],
  rating: null,
  sessions: 0,
  takingRequests: true,
};
const request = {
  id: 'r1',
  status: 'open',
  unit: { id: 'u1', code: 'CSC 2100', title: 'DS' },
  message: 'Help me please',
  preferredTimes: ['Sat'],
  tutor: { id: 't1', name: 'Okello Brian' },
  contact: null,
  canRate: false,
  rating: null,
};
const application = { id: 'a1', kind: 'student', status: 'open', units: [] };

describe('ApiTutorSource', () => {
  it('lists and opens tutors with the session cookie', async () => {
    const { source, calls } = fakeApi({
      'GET /tutors': json({ tutors: [tutor, {}] }),
      'GET /tutors/t1': json(tutor),
      'GET /tutors/gone': json({ code: 'TUTOR_NOT_FOUND' }, 404),
    });
    const list = await source.list();
    expect(list.ok && list.value.map((t) => t.id)).toEqual(['t1']);
    expect(calls[0].credentials).toBe('include');
    expect((await source.find('t1')).ok).toBe(true);
    expect(await source.find('gone')).toEqual({ ok: false, problem: 'not_found' });
  });

  it('sends, cancels and rates requests', async () => {
    const { source, calls } = fakeApi({
      'POST /tutors/t1/requests': json(request),
      'POST /tutors/t2/requests': json({ code: 'VERIFIED_STUDENT_REQUIRED' }, 403),
      'GET /me/tutoring/requests/sent': json({ requests: [request] }),
      'POST /me/tutoring/requests/r1/cancel': json({ ...request, status: 'cancelled' }),
      'POST /me/tutoring/requests/r1/rating': json({ ...request, rating: { stars: 4 } }),
    });
    const input = {
      courseUnitId: 'u1',
      message: ' Help me please ',
      preferredTimes: [' Sat ', ''],
    };
    expect((await source.sendRequest('t1', input)).ok).toBe(true);
    expect(calls[0].body).toEqual({
      courseUnitId: 'u1',
      message: 'Help me please',
      preferredTimes: ['Sat'],
    });
    expect(await source.sendRequest('t2', input)).toEqual({
      ok: false,
      problem: 'verify_required',
    });
    expect((await source.sent()).ok).toBe(true);
    const cancelled = await source.cancel('r1');
    expect(cancelled.ok && cancelled.value.status).toBe('cancelled');
    await source.rate('r1', 4, '  ');
    expect(calls.at(-1)?.body).toEqual({ stars: 4 });
    await source.rate('r1', 4, ' Good ');
    expect(calls.at(-1)?.body).toEqual({ stars: 4, review: 'Good' });
  });

  it('reads my tutoring, answers requests and saves the profile', async () => {
    const received = { ...request, student: { name: 'Sarah', programme: null } };
    const { source, calls } = fakeApi({
      'GET /me/tutoring': json({ profile: { ...tutor, paused: false }, application }),
      'GET /me/tutoring/requests/received': json({ requests: [received] }),
      'POST /me/tutoring/requests/r1/accept': json({ ...received, status: 'accepted' }),
      'POST /me/tutoring/requests/r1/decline': json({ ...received, status: 'declined' }),
      'PUT /me/tutoring/profile': json({ code: 'PHONE_INVALID' }, 400),
    });
    const mine = await source.mine();
    expect(mine.ok && mine.value.profile?.paused).toBe(false);
    expect(mine.ok && mine.value.application?.id).toBe('a1');
    expect((await source.received()).ok).toBe(true);
    expect((await source.accept('r1')).ok).toBe(true);
    await source.decline('r1', 'busy');
    expect(calls.at(-1)?.body).toEqual({ reason: 'busy' });
    expect(await source.updateProfile({ phone: '123' })).toEqual({
      ok: false,
      problem: 'phone_invalid',
    });
  });

  it('applies: starts, sends each document to its link, then finishes', async () => {
    const slip = new File(['%PDF'], 'slip.pdf', { type: 'application/pdf' });
    const { source, calls } = fakeApi({
      'POST /me/tutoring/applications': json({
        application: { ...application, status: 'awaiting_files' },
        uploads: [
          { kind: 'results_slip', url: 'https://r2.test/a1', headers: { 'content-type': 'x' } },
        ],
      }),
      'PUT https://r2.test/a1': () => new Response(null, { status: 200 }),
      'POST /me/tutoring/applications/a1/finish': json(application),
    });
    const result = await source.apply({
      kind: 'student',
      units: [{ courseUnitId: 'u1', grade: 'A' }],
      files: [{ kind: 'results_slip', file: slip }],
    });
    expect(result.ok && result.value.status).toBe('open');
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST /me/tutoring/applications',
      'PUT https://r2.test/a1',
      'POST /me/tutoring/applications/a1/finish',
    ]);
    expect(calls[0].body).toEqual({
      kind: 'student',
      units: [{ courseUnitId: 'u1', grade: 'A' }],
      files: [{ kind: 'results_slip', name: 'slip.pdf', sizeBytes: 4 }],
    });
    expect(calls[1].body).toBe(slip);
  });

  it('says why when an upload or the network fails', async () => {
    const started = json({
      application,
      uploads: [{ kind: 'national_id', url: 'https://r2.test/x', headers: {} }],
    });
    const { source } = fakeApi({
      'POST /me/tutoring/applications': started,
      'PUT https://r2.test/x': () => new Response(null, { status: 403 }),
    });
    const input = {
      kind: 'external' as const,
      headline: 'BSc',
      units: [{ courseUnitId: 'u1' }],
      files: [{ kind: 'national_id' as const, file: new File(['x'], 'id.jpg') }],
    };
    expect(await source.apply(input)).toEqual({ ok: false, problem: 'upload_failed' });
    expect(await source.apply({ ...input, files: [] })).toEqual({
      ok: false,
      problem: 'upload_failed',
    });

    const broken = new ApiTutorSource(API, async () => {
      throw new Error('offline');
    });
    expect(await broken.list()).toEqual({ ok: false, problem: 'network' });
    for (const [status, problem] of [
      [401, 'signed_out'],
      [403, 'verify_required'],
      [429, 'too_many'],
      [400, 'invalid'],
      [500, 'network'],
    ] as const) {
      const { source: s } = fakeApi({ 'GET /tutors': () => new Response('nope', { status }) });
      expect(await s.list()).toEqual({ ok: false, problem });
    }
  });
});
