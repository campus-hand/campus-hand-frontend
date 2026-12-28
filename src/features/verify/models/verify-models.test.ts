import { describe, expect, it, vi } from 'vitest';
import type { PlaceStore } from '@/features/place/models/preview-place-source';
import { PreviewPlaceSource } from '@/features/place/models/preview-place-source';
import { ApiVerifySource, statusFromApi } from './api-verify-source';
import { createVerifySource } from './create-verify-source';
import { PreviewVerifySource } from './preview-verify-source';
import {
  codeFieldError,
  emailFieldError,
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
    ] as const;
    for (const problem of problems) {
      expect(verifyProblemMessage({ ok: false, problem })).not.toBe('');
    }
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
    ).toEqual({ verified: null, pending: null, institution: null });
    expect(
      statusFromApi({
        verified: { method: 'university_email', verifiedAt: '2027-02-01T08:00:00.000Z' },
      }).verified,
    ).toEqual({
      method: 'university_email',
      email: null,
      verifiedAt: new Date('2027-02-01T08:00:00.000Z'),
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
      status: { verified: null, pending: null, institution: null },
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
