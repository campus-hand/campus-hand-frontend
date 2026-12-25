import { describe, expect, it } from 'vitest';
import { SiteRoutes } from '@/lib/routes';
import { ApiPlaceSource, placeFromApi } from './api-place-source';
import { createPlaceSource } from './create-place-source';
import {
  changeDateLabel,
  matchesProgramme,
  PlaceDraft,
  type PlaceInstitution,
  type PlaceProgramme,
  placeProblemMessage,
} from './place';
import { type PlaceStore, PreviewPlaceSource } from './preview-place-source';

const mak: PlaceInstitution = {
  id: 'i1',
  slug: 'mak',
  name: 'Makerere University',
  shortName: 'MAK',
};
const kyu: PlaceInstitution = {
  id: 'i2',
  slug: 'kyu',
  name: 'Kyambogo University',
  shortName: 'KYU',
};
const bscs: PlaceProgramme = {
  id: 'p1',
  code: 'BSCS',
  name: 'BSc Computer Science',
  durationYears: 3,
};
const dip: PlaceProgramme = {
  id: 'p2',
  code: 'DCS',
  name: 'Diploma in Computer Science',
  durationYears: 2,
};

describe('PlaceDraft', () => {
  it('clears the programme when the institution changes, keeps it when it does not', () => {
    const d = new PlaceDraft().withInstitution(mak).withProgramme(bscs).withYear(3);
    expect(d.withInstitution(mak)).toBe(d);
    const moved = d.withInstitution(kyu);
    expect(moved.programme).toBeNull();
    expect(moved.year).toBeNull();
  });

  it('keeps the year only if the new programme lasts that long', () => {
    const d = new PlaceDraft(mak, bscs, 3);
    expect(d.withProgramme(dip).year).toBeNull();
    expect(new PlaceDraft(mak, bscs, 2).withProgramme(dip).year).toBe(2);
  });

  it('offers years up to the programme length and saves only when complete', () => {
    const d = new PlaceDraft(mak, bscs);
    expect(d.years).toEqual([1, 2, 3]);
    expect(d.toSave()).toBeNull();
    expect(d.withYear(2).withSemester(2).toSave()).toEqual({
      institutionId: 'i1',
      programmeId: 'p1',
      yearOfStudy: 2,
      semester: 2,
    });
  });

  it('starts from a saved place', () => {
    const d = PlaceDraft.from({ institution: mak, programme: bscs, yearOfStudy: 2, semester: 2 });
    expect(d.toSave()).toMatchObject({ yearOfStudy: 2, semester: 2 });
    expect(PlaceDraft.from(null).institution).toBeNull();
  });
});

describe('place helpers', () => {
  it('matches programmes by every word of the name or code', () => {
    expect(matchesProgramme(bscs, 'computer sci')).toBe(true);
    expect(matchesProgramme(bscs, 'bscs')).toBe(true);
    expect(matchesProgramme(bscs, 'computer law')).toBe(false);
    expect(matchesProgramme(bscs, '  ')).toBe(true);
  });

  it('dates the next change in Kampala time and explains each problem', () => {
    const at = new Date('2027-01-18T22:30:00Z'); // 01:30 on 19 January in Kampala
    expect(changeDateLabel(at)).toBe('19 January 2027');
    expect(placeProblemMessage('institution_locked', at)).toBe(
      'You can change your university again on 19 January 2027.',
    );
    expect(placeProblemMessage('institution_locked')).toMatch(/recently/);
    for (const p of [
      'signed_out',
      'too_many',
      'institution_not_found',
      'programme_not_found',
      'year_out_of_range',
      'network',
    ] as const) {
      expect(placeProblemMessage(p)).not.toBe('');
    }
  });

  it('sends a first confirmation to the picker, carrying where to go next', () => {
    expect(SiteRoutes.placeAfterSignUp('/home')).toBe('/place?from=signup');
    expect(SiteRoutes.placeAfterSignUp('/blog')).toBe('/place?from=signup&returnTo=%2Fblog');
  });
});

describe('placeFromApi', () => {
  it('reads a saved place and the lock date', () => {
    const s = placeFromApi({
      place: {
        institution: mak,
        programme: bscs,
        yearOfStudy: 2,
        semester: 2,
        institutionChosenAt: '2026-12-20T08:00:00Z',
      },
      institutionLockedUntil: '2027-01-19T08:00:00Z',
    });
    expect(s.place).toEqual({ institution: mak, programme: bscs, yearOfStudy: 2, semester: 2 });
    expect(s.institutionLockedUntil?.toISOString()).toBe('2027-01-19T08:00:00.000Z');
  });

  it('treats a missing or broken place as none', () => {
    expect(placeFromApi({ place: null, institutionLockedUntil: null })).toEqual({
      place: null,
      institutionLockedUntil: null,
    });
    expect(
      placeFromApi({ place: { institution: {}, programme: bscs, yearOfStudy: 1 } }).place,
    ).toBeNull();
    expect(placeFromApi('nonsense').place).toBeNull();
  });
});

function fake(status: number, body: unknown, calls: { url: string; init?: RequestInit }[] = []) {
  return async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  };
}

describe('ApiPlaceSource', () => {
  it('reads and saves the place with the session cookie', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const source = new ApiPlaceSource(
      'https://api.test',
      fake(200, { place: null, institutionLockedUntil: null }, calls),
    );
    expect(await source.current()).toEqual({
      ok: true,
      summary: { place: null, institutionLockedUntil: null },
    });
    await source.save({ institutionId: 'i1', programmeId: 'p1', yearOfStudy: 1, semester: 2 });
    expect(calls[1].url).toBe('https://api.test/me/place');
    expect(calls[1].init).toMatchObject({ method: 'PUT', credentials: 'include' });
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({
      institutionId: 'i1',
      programmeId: 'p1',
      yearOfStudy: 1,
      semester: 2,
    });
  });

  it('maps the API refusals', async () => {
    const save = (status: number, body: unknown) =>
      new ApiPlaceSource('https://api.test', fake(status, body)).save({
        institutionId: 'i1',
        programmeId: 'p1',
        yearOfStudy: 1,
        semester: 1,
      });
    expect(await save(401, {})).toEqual({ ok: false, problem: 'signed_out' });
    expect(await save(429, {})).toEqual({ ok: false, problem: 'too_many' });
    expect(await save(404, { code: 'INSTITUTION_NOT_FOUND' })).toEqual({
      ok: false,
      problem: 'institution_not_found',
    });
    const locked = await save(409, {
      code: 'INSTITUTION_LOCKED',
      nextChangeAt: '2027-01-19T08:00:00Z',
    });
    expect(locked).toMatchObject({ ok: false, problem: 'institution_locked' });
    expect(!locked.ok && locked.nextChangeAt?.toISOString()).toBe('2027-01-19T08:00:00.000Z');
    expect(await save(500, {})).toEqual({ ok: false, problem: 'network' });
    const offline = new ApiPlaceSource('https://api.test', async () => {
      throw new TypeError('offline');
    });
    expect(await offline.current()).toEqual({ ok: false, problem: 'network' });
  });

  it('lists institutions, programmes and term course units from the catalogue', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const list = (body: unknown) => new ApiPlaceSource('https://api.test', fake(200, body, calls));
    expect(
      await list({ items: [{ ...mak, type: 'university' }, { slug: 'no-id' }] }).institutions(),
    ).toEqual([mak]);
    expect(await list({ items: [bscs, { id: 'x' }] }).programmes('mak')).toEqual([bscs]);
    expect(await list({ items: [{ code: 'CSC 2100' }, {}] }).termUnitCodes('p1', 2, 1)).toEqual([
      'CSC 2100',
    ]);
    expect(calls.map((c) => c.url)).toEqual([
      'https://api.test/catalogue/institutions',
      'https://api.test/catalogue/institutions/mak/programmes',
      'https://api.test/catalogue/programmes/p1/course-units?year=2&semester=1',
    ]);
    const down = new ApiPlaceSource('https://api.test', fake(503, {}));
    expect(await down.institutions()).toBeNull();
    expect(await down.programmes('mak')).toBeNull();
    expect(await down.termUnitCodes('p1', 1, 1)).toEqual([]);
  });
});

function memory(): PlaceStore {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v) };
}

describe('PreviewPlaceSource', () => {
  it('saves a place for the tab and applies the 30-day institution rule', async () => {
    let now = Date.parse('2026-12-20T08:00:00Z');
    const source = new PreviewPlaceSource(memory(), () => now);
    expect(await source.current()).toEqual({
      ok: true,
      summary: { place: null, institutionLockedUntil: null },
    });
    const [sample] = await source.institutions();
    const [programme] = (await source.programmes(sample.slug)) ?? [];
    const saved = await source.save({
      institutionId: sample.id,
      programmeId: programme.id,
      yearOfStudy: 2,
      semester: 1,
    });
    expect(saved.ok && saved.summary.place?.programme.id).toBe(programme.id);
    expect(saved.ok && saved.summary.institutionLockedUntil?.toISOString()).toBe(
      '2027-01-19T08:00:00.000Z',
    );
    expect((await source.termUnitCodes(programme.id, 2, 1)).length).toBeGreaterThan(0);

    expect(
      await source.save({
        institutionId: 'nowhere',
        programmeId: programme.id,
        yearOfStudy: 1,
        semester: 1,
      }),
    ).toEqual({ ok: false, problem: 'institution_not_found' });
    expect(
      await source.save({
        institutionId: sample.id,
        programmeId: 'nope',
        yearOfStudy: 1,
        semester: 1,
      }),
    ).toEqual({ ok: false, problem: 'programme_not_found' });
    expect(
      await source.save({
        institutionId: sample.id,
        programmeId: programme.id,
        yearOfStudy: programme.durationYears + 1,
        semester: 1,
      }),
    ).toEqual({ ok: false, problem: 'year_out_of_range' });

    now = Date.parse('2027-01-20T08:00:00Z');
    const later = await source.current();
    expect(later.ok && later.summary.institutionLockedUntil).toBeNull();
  });

  it('uses the preview unless production or api mode', () => {
    expect(createPlaceSource({}).mode).toBe('preview');
    expect(createPlaceSource({ mode: 'api', apiUrl: 'https://api.test' }).mode).toBe('api');
    expect(createPlaceSource({ appEnv: 'production' }).mode).toBe('api');
  });
});
