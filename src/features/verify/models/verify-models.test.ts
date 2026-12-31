import { describe, expect, it, vi } from 'vitest';
import type { PlaceStore } from '@/features/place/models/preview-place-source';
import { PreviewPlaceSource } from '@/features/place/models/preview-place-source';
import type { FilePut } from '@/lib/file-put';
import { ApiVerifySource, idCheckFromApi, statusFromApi } from './api-verify-source';
import { createVerifySource } from './create-verify-source';
import { PreviewVerifySource } from './preview-verify-source';
import { IdPhoto, idReasonMessage, PhotoShrinker, RegNumber } from './student-id';
import {
  codeFieldError,
  emailFieldError,
  needsStudentId,
  UniversityEmail,
  verifyProblemMessage,
} from './verification';

function memory(): PlaceStore {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v) };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const apiStatus = {
  verified: null,
  pending: {
    email: 'nakato@students.mak.ac.ug',
    expiresAt: '2027-02-01T08:10:00.000Z',
    resendAt: '2027-02-01T08:01:00.000Z',
    attemptsLeft: 5,
  },
  institution: {
    id: 'i1',
    name: 'Makerere University',
    shortName: 'MAK',
    emailDomains: ['students.mak.ac.ug'],
  },
};

describe('UniversityEmail and field checks', () => {
  it('matches domains exactly, in any case', () => {
    const domains = ['students.mak.ac.ug'];
    expect(UniversityEmail.onDomain(' S.Nakato@Students.MAK.ac.ug ', domains)).toBe(true);
    expect(UniversityEmail.onDomain('a@evilstudents.mak.ac.ug', domains)).toBe(false);
    expect(UniversityEmail.onDomain('a@students.mak.ac.ug.evil.com', domains)).toBe(false);
    expect(UniversityEmail.onDomain('a@mak.ac.ug', domains)).toBe(false);
    expect(UniversityEmail.domainsLabel(['a.ac.ug', 'b.ac.ug'])).toBe('@a.ac.ug or @b.ac.ug');
  });

  it('explains what is wrong with the email or code before sending', () => {
    const domains = ['students.mak.ac.ug'];
    expect(emailFieldError('', domains)).toBe('Enter your university email.');
    expect(emailFieldError('nakato', domains)).toBe('Enter a full email address.');
    expect(emailFieldError('nakato@gmail.com', domains)).toBe(
      'Use your university email, ending in @students.mak.ac.ug.',
    );
    expect(emailFieldError('nakato@students.mak.ac.ug', domains)).toBeNull();
    expect(codeFieldError('')).toBe('Enter the 6-digit code from the email.');
    expect(codeFieldError('123')).toBe('The code has 6 digits.');
    expect(codeFieldError('123456')).toBeNull();
  });

  it('has words for every problem', () => {
    const problems = [
      'signed_out',
      'network',
      'too_many',
      'place_required',
      'already_verified',
      'email_domain',
      'resend_too_soon',
      'no_code',
      'code_expired',
      'wrong_code',
      'too_many_attempts',
      'place_changed',
      'email_in_use',
      'reg_number_in_use',
      'check_waiting',
      'photo_type',
      'photo_too_large',
      'photo_refused',
      'upload_failed',
      'uploads_off',
    ] as const;
    const offline = verifyProblemMessage({ ok: false, problem: 'network' });
    for (const problem of problems) {
      const words = verifyProblemMessage({ ok: false, problem });
      expect(words).not.toBe('');
      if (problem !== 'network') expect(words).not.toBe(offline);
    }
    expect(verifyProblemMessage({ ok: false, problem: 'reg_number_in_use' })).toBe(
      'This registration number is already in use. Contact support.',
    );
    expect(verifyProblemMessage({ ok: false, problem: 'wrong_code', attemptsLeft: 1 })).toBe(
      'That code is not right. You have 1 try left.',
    );
    expect(verifyProblemMessage({ ok: false, problem: 'wrong_code', attemptsLeft: 3 })).toBe(
      'That code is not right. You have 3 tries left.',
    );
    expect(verifyProblemMessage({ ok: false, problem: 'email_domain', domains: [] })).toContain(
      'student ID',
    );
    expect(
      verifyProblemMessage({ ok: false, problem: 'email_domain', domains: ['students.mak.ac.ug'] }),
    ).toContain('@students.mak.ac.ug');
  });
});

describe('student ID rules', () => {
  it('checks the registration number as the API does', () => {
    expect(RegNumber.normalise('  24/u/12345   ps ')).toBe('24/U/12345 PS');
    expect(RegNumber.fieldError('')).toBe('Enter your registration number.');
    expect(RegNumber.fieldError('24_U_1')).toBe(
      'Use only letters, numbers, slashes (/) and dashes (-).',
    );
    expect(RegNumber.fieldError('24')).toBe('Enter the registration number as it is printed.');
    expect(RegNumber.fieldError('2'.repeat(41))).toBe(
      'Enter the registration number as it is printed.',
    );
    expect(RegNumber.fieldError('24/U/12345/PS')).toBeNull();
    expect(RegNumber.fieldError('2400-701-1234')).toBeNull();
  });

  it('takes JPG or PNG up to 10 MB, and sends it under a plain name', () => {
    const file = (name: string, type: string, size = 1) => ({ name, type, size });
    expect(IdPhoto.fieldError(null)).toBe('Add a photo.');
    expect(IdPhoto.fieldError(file('a.heic', 'image/heic'))).toBe('Use a JPG or PNG photo.');
    expect(IdPhoto.fieldError(file('a.pdf', ''))).toBe('Use a JPG or PNG photo.');
    expect(IdPhoto.fieldError(file('a.jpg', 'image/jpeg', IdPhoto.MAX_BYTES + 1))).toBe(
      'The photo must be 10 MB or smaller.',
    );
    expect(IdPhoto.fieldError(file('a.jpg', 'image/jpeg', IdPhoto.MAX_BYTES))).toBeNull();
    expect(IdPhoto.extension(file('scan.JPEG', ''))).toBe('jpg');
    expect(IdPhoto.extension(file('scan.png', ''))).toBe('png');
    expect(IdPhoto.uploadName(file('Sarah Nakato ID.png', 'image/png'))).toBe('photo.png');
    expect(IdPhoto.uploadName(file('IMG_1.jpg', 'image/jpeg'))).toBe('photo.jpg');
  });

  it('has words for the moderator reasons it knows', () => {
    for (const key of [
      'blurry',
      'details-mismatch',
      'expired',
      'not-student-document',
      'reg-number-in-use',
    ]) {
      expect(idReasonMessage(key)).toBeTruthy();
    }
    expect(idReasonMessage('something-new')).toBeNull();
    expect(idReasonMessage(null)).toBeNull();
  });

  it('leaves small photos alone, and large ones when the browser cannot draw them', async () => {
    const shrinker = new PhotoShrinker();
    const small = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    expect(await shrinker.prepare(small)).toBe(small);
    const large = new File([new Uint8Array(PhotoShrinker.SHRINK_ABOVE_BYTES + 1)], 'a.jpg', {
      type: 'image/jpeg',
    });
    // jsdom has no createImageBitmap.
    expect(await shrinker.prepare(large)).toBe(large);
  });

  it('scales a large photo down to a JPEG when it comes out smaller', async () => {
    const large = new File([new Uint8Array(PhotoShrinker.SHRINK_ABOVE_BYTES + 1)], 'a.png', {
      type: 'image/png',
    });
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 5120, height: 2560, close })),
    );
    const drawImage = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ fillRect: vi.fn(), drawImage } as unknown as CanvasRenderingContext2D);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((done) => done(new Blob(['small'], { type: 'image/jpeg' })));
    try {
      const ready = await new PhotoShrinker().prepare(large);
      expect(ready).toMatchObject({ name: 'photo.jpg', type: 'image/jpeg', size: 5 });
      expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2560, 1280);
      expect(close).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      getContext.mockRestore();
      toBlob.mockRestore();
    }
  });
});

describe('ApiVerifySource', () => {
  it('reads the status and drops what it cannot use', () => {
    const status = statusFromApi(apiStatus);
    expect(status.pending).toEqual({
      email: 'nakato@students.mak.ac.ug',
      expiresAt: new Date('2027-02-01T08:10:00.000Z'),
      resendAt: new Date('2027-02-01T08:01:00.000Z'),
      attemptsLeft: 5,
    });
    expect(status.institution?.emailDomains).toEqual(['students.mak.ac.ug']);
    expect(
      statusFromApi({
        verified: { method: 'university_email', email: 'a@b.ug', verifiedAt: 'nope' },
        pending: { email: '' },
        institution: { name: 'No id' },
      }),
    ).toEqual({ verified: null, pending: null, institution: null, idCheck: null });
    expect(
      statusFromApi({
        verified: { method: 'university_email', verifiedAt: '2027-02-01T08:00:00.000Z' },
      }).verified,
    ).toEqual({
      method: 'university_email',
      email: null,
      verifiedAt: new Date('2027-02-01T08:00:00.000Z'),
      expiresAt: null,
    });
  });

  it('reads the photo check and when an admission letter lapses', () => {
    const status = statusFromApi({
      ...apiStatus,
      verified: {
        method: 'admission_letter',
        email: null,
        verifiedAt: '2027-02-01T08:00:00.000Z',
        expiresAt: '2027-08-01T08:00:00.000Z',
      },
      idCheck: {
        id: 'c1',
        kind: 'admission_letter',
        status: 'approved',
        regNumber: '24/U/12345/PS',
        submittedAt: '2027-01-31T08:00:00.000Z',
        decidedAt: '2027-02-01T08:00:00.000Z',
        reason: null,
        note: '',
      },
    });
    expect(status.verified?.expiresAt).toEqual(new Date('2027-08-01T08:00:00.000Z'));
    expect(needsStudentId(status)).toBe(true);
    expect(status.idCheck).toEqual({
      id: 'c1',
      kind: 'admission_letter',
      status: 'approved',
      regNumber: '24/U/12345/PS',
      submittedAt: new Date('2027-01-31T08:00:00.000Z'),
      decidedAt: new Date('2027-02-01T08:00:00.000Z'),
      reason: null,
      note: null,
    });
    expect(idCheckFromApi({ id: 'c1', kind: 'passport', status: 'open' })).toBeNull();
    expect(idCheckFromApi({ id: 'c1', kind: 'student_id', status: 'lost' })).toBeNull();
    expect(needsStudentId(statusFromApi(apiStatus))).toBe(false);
  });

  it('sends a photo: start, PUT to storage, finish, then the new status', async () => {
    const open = {
      ...apiStatus,
      pending: null,
      idCheck: { id: 'c1', kind: 'student_id', status: 'open', regNumber: '24/U/1/PS' },
    };
    const fetcher = vi
      .fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        json(200, {
          check: { id: 'c1' },
          upload: {
            url: 'https://r2.test/put',
            method: 'PUT',
            headers: { 'Content-Type': 'image/jpeg', bad: 1 },
          },
        }),
      )
      .mockResolvedValueOnce(json(200, { id: 'c1', status: 'open' }))
      .mockResolvedValueOnce(json(200, open));
    const put = vi.fn<FilePut>().mockResolvedValue(true);
    const api = new ApiVerifySource('https://api.test', fetcher, put);
    const photo = new File(['x'.repeat(10)], 'IMG_2041 Sarah.JPG', { type: 'image/jpeg' });
    const onProgress = vi.fn();

    const result = await api.sendIdPhoto(
      { kind: 'student_id', regNumber: '24/U/1/PS', photo },
      onProgress,
    );

    expect(result.ok && result.status.idCheck?.status).toBe('open');
    expect(fetcher.mock.calls[0][0]).toBe('https://api.test/me/verification/student-id');
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      kind: 'student_id',
      regNumber: '24/U/1/PS',
      file: { name: 'photo.jpg', sizeBytes: 10 },
    });
    expect(put).toHaveBeenCalledWith(
      'https://r2.test/put',
      { 'Content-Type': 'image/jpeg' },
      photo,
      onProgress,
    );
    expect(fetcher.mock.calls[1][0]).toBe('https://api.test/me/verification/student-id/c1/finish');
    expect(fetcher.mock.calls[2][0]).toBe('https://api.test/me/verification');
  });

  it('reports each way sending a photo can fail', async () => {
    const photo = new File(['x'], 'photo.png', { type: 'image/png' });
    const input = { kind: 'student_id' as const, regNumber: '24/U/1/PS', photo };
    const started = json(200, { check: { id: 'c1' }, upload: { url: 'https://r2.test/put' } });
    const run = async (answers: Response[], put: FilePut = async () => true) => {
      const fetcher = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
      for (const answer of answers) fetcher.mockResolvedValueOnce(answer);
      return new ApiVerifySource('https://api.test', fetcher, put).sendIdPhoto(input, () => {});
    };

    expect(await run([json(409, { code: 'REG_NUMBER_IN_USE' })])).toEqual({
      ok: false,
      problem: 'reg_number_in_use',
    });
    expect(await run([json(409, { code: 'CHECK_WAITING' })])).toMatchObject({
      problem: 'check_waiting',
    });
    expect(await run([json(503, { code: 'UPLOADS_OFF' })])).toMatchObject({
      problem: 'uploads_off',
    });
    expect(await run([json(200, { check: {}, upload: {} })])).toMatchObject({
      problem: 'network',
    });
    expect(await run([started.clone()], async () => false)).toMatchObject({
      problem: 'upload_failed',
    });
    expect(await run([started.clone()], () => Promise.reject(new Error('aborted')))).toMatchObject({
      problem: 'upload_failed',
    });
    expect(await run([started.clone(), json(400, { code: 'FILE_TYPE_MISMATCH' })])).toMatchObject({
      problem: 'photo_refused',
    });
  });

  it('calls the routes with the cookie and maps the error codes', async () => {
    const fetcher = vi
      .fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(json(200, apiStatus))
      .mockResolvedValueOnce(
        json(400, { code: 'EMAIL_DOMAIN_NOT_ALLOWED', domains: ['students.mak.ac.ug'] }),
      )
      .mockResolvedValueOnce(
        json(429, { code: 'RESEND_TOO_SOON', resendAt: '2027-02-01T08:01:00.000Z' }),
      )
      .mockResolvedValueOnce(json(400, { code: 'WRONG_CODE', attemptsLeft: 4 }))
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(429, { message: 'ThrottlerException' }))
      .mockResolvedValueOnce(json(500, {}))
      .mockRejectedValueOnce(new TypeError('offline'));
    const api = new ApiVerifySource('https://api.test', fetcher);

    expect((await api.status()).ok).toBe(true);
    expect(fetcher.mock.calls[0][0]).toBe('https://api.test/me/verification');
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include' });

    expect(await api.sendCode('nakato@gmail.com')).toEqual({
      ok: false,
      problem: 'email_domain',
      domains: ['students.mak.ac.ug'],
    });
    expect(fetcher.mock.calls[1][0]).toBe('https://api.test/me/verification/university-email');
    expect(fetcher.mock.calls[1][1]?.body).toBe(JSON.stringify({ email: 'nakato@gmail.com' }));

    expect(await api.sendCode('nakato@students.mak.ac.ug')).toEqual({
      ok: false,
      problem: 'resend_too_soon',
      resendAt: new Date('2027-02-01T08:01:00.000Z'),
    });
    expect(await api.confirm('000000')).toEqual({
      ok: false,
      problem: 'wrong_code',
      attemptsLeft: 4,
    });
    expect(fetcher.mock.calls[3][0]).toBe(
      'https://api.test/me/verification/university-email/confirm',
    );
    expect(await api.status()).toEqual({ ok: false, problem: 'signed_out' });
    expect(await api.status()).toEqual({ ok: false, problem: 'too_many' });
    expect(await api.status()).toEqual({ ok: false, problem: 'network' });
    expect(await api.status()).toEqual({ ok: false, problem: 'network' });
  });
});

describe('PreviewVerifySource', () => {
  async function setup() {
    const store = memory();
    let now = Date.parse('2027-02-01T08:00:00Z');
    const places = new PreviewPlaceSource(store, () => now);
    const verify = new PreviewVerifySource(store, places, () => now);
    const pick = async (index = 0) => {
      const list = await places.institutions();
      const institution = list[index];
      const [programme] = await places.programmes(institution.slug);
      await places.save({
        institutionId: institution.id,
        programmeId: programme.id,
        yearOfStudy: 1,
        semester: 1,
      });
      return institution;
    };
    return { verify, pick, later: (ms: number) => (now += ms) };
  }

  it('needs a place, then follows the API rules with code 123456', async () => {
    const { verify, pick, later } = await setup();
    expect(await verify.status()).toEqual({
      ok: true,
      status: { verified: null, pending: null, institution: null, idCheck: null },
    });
    expect(await verify.sendCode('a@b.ug')).toEqual({ ok: false, problem: 'place_required' });
    expect(await verify.confirm('123456')).toEqual({ ok: false, problem: 'no_code' });

    const institution = await pick();
    const domain = PreviewVerifySource.domainFor(institution.slug);
    expect((await verify.sendCode('nakato@gmail.com')).ok).toBe(false);
    const sent = await verify.sendCode(`Nakato@${domain.toUpperCase()}`);
    expect(sent.ok && sent.status.pending?.email).toBe(`nakato@${domain}`);
    expect(await verify.sendCode(`nakato@${domain}`)).toMatchObject({
      problem: 'resend_too_soon',
    });

    for (const left of [4, 3, 2, 1]) {
      expect(await verify.confirm('111111')).toEqual({
        ok: false,
        problem: 'wrong_code',
        attemptsLeft: left,
      });
    }
    expect(await verify.confirm('111111')).toEqual({ ok: false, problem: 'too_many_attempts' });
    expect(await verify.confirm(PreviewVerifySource.CODE)).toEqual({
      ok: false,
      problem: 'too_many_attempts',
    });

    later(61_000);
    await verify.sendCode(`nakato@${domain}`);
    expect(await verify.confirm(PreviewVerifySource.EXPIRED_CODE)).toEqual({
      ok: false,
      problem: 'code_expired',
    });
    const done = await verify.confirm(PreviewVerifySource.CODE);
    expect(done.ok && done.status.verified?.email).toBe(`nakato@${domain}`);
    expect(await verify.sendCode(`nakato@${domain}`)).toEqual({
      ok: false,
      problem: 'already_verified',
    });

    later(10 * 60_000);
    expect(await verify.confirm(PreviewVerifySource.CODE)).toEqual({
      ok: false,
      problem: 'no_code',
    });
  });

  it('takes a photo to a moderator who keeps it open', async () => {
    const { verify, pick } = await setup();
    const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    const send = (regNumber: string, file = photo) =>
      verify.sendIdPhoto({ kind: 'admission_letter', regNumber, photo: file }, () => {});
    expect(await send('24/U/1/PS')).toEqual({ ok: false, problem: 'place_required' });
    await pick();
    expect(await send(' 00/u/00000/ps ')).toEqual({ ok: false, problem: 'reg_number_in_use' });
    expect(await send('24/U/1/PS', new File(['x'], 'a.gif', { type: 'image/gif' }))).toEqual({
      ok: false,
      problem: 'photo_type',
    });
    const sent = await send('24/u/1/ps');
    expect(sent.ok && sent.status.idCheck).toMatchObject({
      kind: 'admission_letter',
      status: 'open',
      regNumber: '24/U/1/PS',
    });
    expect(await send('24/U/1/PS')).toEqual({ ok: false, problem: 'check_waiting' });
  });

  it('expires codes after 10 minutes', async () => {
    const { verify, pick, later } = await setup();
    const institution = await pick();
    await verify.sendCode(`nakato@${PreviewVerifySource.domainFor(institution.slug)}`);
    later(10 * 60_000);
    expect(await verify.confirm(PreviewVerifySource.CODE)).toEqual({
      ok: false,
      problem: 'code_expired',
    });
  });
});

describe('createVerifySource', () => {
  it('uses the API in production or api mode, the preview elsewhere', () => {
    expect(createVerifySource({ appEnv: 'production', apiUrl: 'https://api.test' }).mode).toBe(
      'api',
    );
    expect(createVerifySource({ mode: 'api' }).mode).toBe('api');
    expect(createVerifySource({ appEnv: 'staging' }).mode).toBe('preview');
  });
});
