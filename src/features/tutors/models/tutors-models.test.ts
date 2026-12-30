import { describe, expect, it } from 'vitest';
import { ApiTutorSource, TutoringJson } from './api-tutor-source';
import { createTutorSource } from './create-tutor-source';
import { ApplicationDraft, RequestDraft } from './drafts';
import { PREVIEW_TUTORS, PreviewTutorSource } from './preview-tutor-source';
import { RequestCard } from './request-card';
import type { ReceivedRequest, SentRequest } from './tutoring';
import {
  filterTutors,
  firstNameOf,
  gradesOf,
  initialsOf,
  modesLabel,
  NO_FILTERS,
  ratingLabel,
  sessionsLabel,
  toneFor,
} from './tutors';
import { clockLabel, WeeklyHours } from './weekly-hours';

const NOW = Date.parse('2026-12-20T09:00:00Z');
const HOUR = 3_600_000;
const [brian, kato, sarah] = PREVIEW_TUTORS;

describe('tutors', () => {
  it('labels names, ratings, sessions, grades and modes', () => {
    expect(firstNameOf({ name: 'Dr. Atim Grace' })).toBe('Atim');
    expect(initialsOf('Brian  Okello')).toBe('BO');
    expect(toneFor('brian-okello')).toBe(toneFor('brian-okello'));
    expect(ratingLabel(brian)).toBe('4.9 from 21 ratings');
    expect(ratingLabel({ rating: { average: 5, count: 1 } })).toBe('5.0 from 1 rating');
    expect(ratingLabel(sarah)).toBe('New tutor');
    expect(sessionsLabel({ sessions: 1 })).toBe('1 session');
    expect(gradesOf(brian)).toEqual(['A in CSC 2100', 'A in CSC 1202']);
    expect(gradesOf(kato)).toEqual([]);
    expect(modesLabel(['in_person', 'online'])).toBe('In person or online');
  });

  it('filters by course unit, kind and online', () => {
    const ids = (f: Partial<typeof NO_FILTERS>) =>
      filterTutors(PREVIEW_TUTORS, { ...NO_FILTERS, ...f }).map((t) => t.id);
    expect(ids({})).toHaveLength(3);
    expect(ids({ unitCode: 'CSC 2104' })).toEqual(['kato-joseph']);
    expect(ids({ seniorStudents: true })).toEqual(['brian-okello', 'nakato-sarah']);
    expect(ids({ seniorStudents: true, external: true })).toHaveLength(3);
    expect(ids({ online: true })).toEqual(['brian-okello', 'kato-joseph']);
  });
});

describe('WeeklyHours', () => {
  it('reads as one line per day, Monday first, and checks each row', () => {
    const hours = new WeeklyHours([
      { day: 0, from: '14:00', to: '16:00' },
      { day: 1, from: '16:00', to: '19:00' },
      { day: 1, from: '08:00', to: '09:30' },
    ]);
    expect(hours.lines()).toEqual([
      'Mon: 8:00 am to 9:30 am, 4:00 pm to 7:00 pm',
      'Sun: 2:00 pm to 4:00 pm',
    ]);
    expect(clockLabel('12:05')).toBe('12:05 pm');
    expect(clockLabel('00:00')).toBe('12:00 am');
    expect(hours.problem()).toBeNull();
    expect(hours.replace(0, { day: 0, from: '16:00', to: '14:00' }).problem()).toMatch(/end after/);
    expect(hours.with({ day: 2, from: '9', to: '10:00' }).problem()).toMatch(/hours and minutes/);
    expect(hours.without(0).rows).toHaveLength(2);
    const many = new WeeklyHours(Array.from({ length: 15 }, () => hours.rows[0]));
    expect(many.problem()).toMatch(/14 rows/);
  });
});

describe('RequestDraft', () => {
  it('needs a unit, a message and 1 to 3 times', () => {
    const empty = new RequestDraft('', '', ['']);
    expect(Object.keys(empty.errors()).sort()).toEqual(['message', 'times', 'unit']);
    let draft = RequestDraft.start('u1').withMessage('Help with binary trees please');
    draft = draft.withTime(0, ' Saturday morning ').addTime().addTime();
    expect(draft.canAddTime).toBe(false);
    expect(draft.addTime()).toBe(draft);
    expect(draft.errors()).toEqual({});
    expect(draft.input()).toEqual({
      courseUnitId: 'u1',
      message: 'Help with binary trees please',
      preferredTimes: ['Saturday morning'],
    });
    expect(draft.removeTime(0).removeTime(0).removeTime(0).times).toEqual(['']);
    expect(draft.withUnit('u2').courseUnitId).toBe('u2');
    expect(draft.withMessage('x'.repeat(501)).errors().message).toMatch(/under 500/);
    expect(draft.withTime(0, 'x'.repeat(61)).errors().times).toMatch(/under 60/);
  });
});

describe('ApplicationDraft', () => {
  const slip = new File(['x'], 'slip.pdf', { type: 'application/pdf' });

  it('asks for grades and a results slip from senior students', () => {
    let draft = ApplicationDraft.start('student');
    expect(draft.problem()).toMatch(/at least one course unit/);
    draft = draft.toggleUnit('u1').toggleUnit('u2').toggleUnit('u2');
    expect(draft.problem()).toMatch(/grade/);
    draft = draft.withGrade('u1', ' A ').withGrade('nope', 'B');
    expect(draft.problem()).toBe('Add your results slip.');
    draft = draft.withFile('results_slip', new File(['x'], 'slip.docx'));
    expect(draft.problem()).toMatch(/^Results slip: Send a photo/);
    draft = draft.withFile('results_slip', slip);
    expect(draft.problem()).toBeNull();
    expect(draft.input()).toEqual({
      kind: 'student',
      units: [{ courseUnitId: 'u1', grade: 'A' }],
      files: [{ kind: 'results_slip', file: slip }],
    });
    expect(draft.withFile('results_slip', null).files).toEqual({});
  });

  it('asks external tutors for what they studied, an ID and a degree', () => {
    let draft = ApplicationDraft.start('student').withKind('external').toggleUnit('u1');
    expect(draft.problem()).toMatch(/what you studied/);
    draft = draft.withHeadline('BSc Computer Science, Makerere');
    expect(draft.problem()).toBe('Add your national id.');
    draft = draft
      .withFile('national_id', new File(['x'], 'id.jpg'))
      .withFile('qualification', new File([], 'degree.pdf'));
    expect(draft.problem()).toBe('Degree or diploma: That file is empty.');
    draft = draft.withFile('qualification', slip);
    expect(draft.input()).toMatchObject({
      kind: 'external',
      headline: 'BSc Computer Science, Makerere',
      units: [{ courseUnitId: 'u1' }],
    });
    expect(
      ApplicationDraft.fileProblem(new File([new Uint8Array(11 * 1024 * 1024)], 'a.png')),
    ).toMatch(/10 MB/);
    let full = ApplicationDraft.start('external');
    for (let i = 0; i < 9; i++) full = full.toggleUnit(`u${i}`);
    expect(full.units.size).toBe(8);
  });
});

describe('RequestCard', () => {
  const base: SentRequest = {
    id: 'r1',
    status: 'open',
    unit: { id: 'u1', code: 'CSC 2100', title: 'Data Structures' },
    message: 'Help please with trees',
    preferredTimes: ['Saturday morning'],
    createdAt: new Date(NOW - HOUR),
    expiresAt: new Date(NOW + 47 * HOUR),
    declineReason: null,
    rating: null,
    tutor: { id: 't1', name: 'Brian Okello' },
    contact: null,
    canRate: false,
  };

  it('says what happens next for each status', () => {
    const open = new RequestCard(base, NOW);
    expect([open.status, open.tone, open.statusLabel]).toEqual([
      'open',
      'waiting',
      'Waiting for an answer',
    ]);
    expect(open.detail).toBe('They have until Tue 22 Dec, 11:00 am to answer.');
    const late = new RequestCard(base, NOW + 48 * HOUR);
    expect(late.status).toBe('expired');
    expect(late.detail).toMatch(/Try another tutor/);
    expect(new RequestCard({ ...base, status: 'accepted' }, NOW).tone).toBe('good');
    expect(
      new RequestCard({ ...base, status: 'declined', declineReason: 'busy' }, NOW).detail,
    ).toBe('They are busy at those times.');
    expect(new RequestCard({ ...base, status: 'declined' }, NOW).detail).toMatch(/can’t take/);
    expect(new RequestCard({ ...base, status: 'cancelled' }, NOW).tone).toBe('closed');

    const received: ReceivedRequest = {
      id: base.id,
      status: base.status,
      unit: base.unit,
      message: base.message,
      preferredTimes: base.preferredTimes,
      createdAt: base.createdAt,
      expiresAt: base.expiresAt,
      declineReason: null,
      rating: null,
      student: { name: 'Sarah', programme: null },
    };
    expect(new RequestCard(received, NOW).detail).toMatch(/^Answer by/);
    expect(RequestCard.applicationLine('open')).toMatch(/checking/);
  });
});

describe('TutoringJson', () => {
  it('reads tutors, requests and applications from the API', () => {
    const student = TutoringJson.tutor({
      id: 't1',
      name: 'Okello Brian',
      kind: 'student',
      programme: { name: 'BSc Computer Science', yearOfStudy: 3 },
      headline: null,
      check: 'results_slip',
      units: [{ id: 'u1', code: 'CSC 2100', title: 'Data Structures', grade: 'A' }],
      bio: 'Hi',
      teachingModes: ['online', 'zoom'],
      weeklyHours: [{ day: 1, from: '16:00', to: '19:00' }],
      rating: { average: 4.5, count: 2 },
      sessions: 3,
      takingRequests: true,
    });
    expect(student).toMatchObject({
      initials: 'OB',
      roleLine: 'Senior student, Year 3 BSc Computer Science',
      check: { label: 'Results slip checked' },
      teachingModes: ['online'],
      rating: { average: 4.5, count: 2 },
    });
    const external = TutoringJson.myProfile({
      id: 't2',
      name: 'Kato',
      kind: 'external',
      headline: 'BSc, Makerere',
      check: 'id_and_degree',
      whatsapp: '+256772000111',
      paused: true,
    });
    expect(external).toMatchObject({
      roleLine: 'BSc, Makerere',
      check: { label: 'ID and degree checked' },
      units: [],
      rating: null,
      whatsapp: '+256772000111',
      phone: null,
      paused: true,
    });
    expect(TutoringJson.tutor({})).toBeNull();
    expect(TutoringJson.myProfile(null)).toBeNull();
    expect(TutoringJson.application({})).toBeNull();

    const sent = TutoringJson.sent({
      id: 'r1',
      status: 'accepted',
      unit: { id: 'u1', code: 'CSC 2100', title: 'DS' },
      preferredTimes: ['Sat'],
      tutor: { id: 't1', name: 'Okello Brian' },
      contact: { whatsapp: '+256772000111', phone: null },
      canRate: true,
      rating: { stars: 5, review: null },
    });
    expect(sent).toMatchObject({ status: 'accepted', canRate: true, contact: { phone: null } });
    expect(TutoringJson.sent({ status: 'weird' }).status).toBe('open');
    expect(
      TutoringJson.received({
        student: { name: 'Sarah', programme: { name: 'BSc CS', yearOfStudy: 1 } },
      }).student,
    ).toEqual({ name: 'Sarah', programme: 'BSc CS, Year 1' });
  });
});

describe('createTutorSource', () => {
  it('uses the API in production or in api mode, otherwise the preview', () => {
    expect(createTutorSource({ appEnv: 'production' }).mode).toBe('api');
    expect(createTutorSource({ mode: 'api', apiUrl: 'http://api' })).toBeInstanceOf(ApiTutorSource);
    expect(createTutorSource({}).mode).toBe('preview');
  });
});

describe('PreviewTutorSource', () => {
  it('sends requests with the API’s rules, cancels and rates', async () => {
    const source = new PreviewTutorSource(0, () => NOW);
    expect((await source.find('nobody')).ok).toBe(false);
    const input = { courseUnitId: 'csc-2100', message: 'Help me please', preferredTimes: ['Sat'] };
    expect(await source.sendRequest('nobody', input)).toEqual({ ok: false, problem: 'not_found' });
    expect(await source.sendRequest('kato-joseph', { ...input, courseUnitId: 'x' })).toEqual({
      ok: false,
      problem: 'not_for_unit',
    });
    const sent = await source.sendRequest('kato-joseph', input);
    expect(sent.ok && sent.value.expiresAt.getTime()).toBe(NOW + 48 * HOUR);
    expect(await source.sendRequest('kato-joseph', input)).toEqual({
      ok: false,
      problem: 'request_open',
    });
    await source.sendRequest('brian-okello', input);
    await source.sendRequest('nakato-sarah', input);
    expect(await source.sendRequest('brian-okello', input)).toMatchObject({ ok: false });

    const list = await source.sent();
    expect(list.ok && list.value).toHaveLength(4);
    const cancelled = await source.cancel(sent.ok ? sent.value.id : '');
    expect(cancelled.ok && cancelled.value.status).toBe('cancelled');
    expect(await source.cancel(sent.ok ? sent.value.id : '')).toEqual({
      ok: false,
      problem: 'not_open',
    });
    expect(await source.cancel('nope')).toEqual({ ok: false, problem: 'not_found' });
    const rated = await source.rate('preview-request-1', 5, ' Great ');
    expect(rated.ok && rated.value.rating).toEqual({ stars: 5, review: 'Great' });
    expect(await source.rate('preview-request-1', 4, '')).toEqual({
      ok: false,
      problem: 'cannot_rate',
    });

    expect(await source.mine()).toEqual({ ok: true, value: { profile: null, application: null } });
    expect(await source.updateProfile({ bio: 'x' })).toEqual({ ok: false, problem: 'not_found' });
    expect(await source.received()).toEqual({ ok: true, value: [] });
    expect((await source.accept()).ok).toBe(false);
    expect((await source.decline()).ok).toBe(false);
    const applied = await source.apply({
      kind: 'student',
      units: [{ courseUnitId: 'csc-2100', grade: 'A' }],
      files: [],
    });
    expect(applied.ok && applied.value.status).toBe('open');
    expect(await source.apply({ kind: 'student', units: [], files: [] })).toEqual({
      ok: false,
      problem: 'application_waiting',
    });
  });
});
