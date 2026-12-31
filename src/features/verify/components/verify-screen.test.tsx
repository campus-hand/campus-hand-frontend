import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { type PlaceStore, PreviewPlaceSource } from '@/features/place/models/preview-place-source';
import { PreviewVerifySource } from '../models/preview-verify-source';
import type { VerificationStatus, VerifyResult, VerifySource } from '../models/verification';
import { VerifyCard } from './verify-card';
import { VerifyScreen } from './verify-screen';

function memory(): PlaceStore {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v) };
}

async function withPlace() {
  const store = memory();
  const places = new PreviewPlaceSource(store);
  const [institution] = await places.institutions();
  const [programme] = await places.programmes(institution.slug);
  await places.save({
    institutionId: institution.id,
    programmeId: programme.id,
    yearOfStudy: 1,
    semester: 1,
  });
  return {
    source: new PreviewVerifySource(store, places),
    institution,
    domain: PreviewVerifySource.domainFor(institution.slug),
  };
}

const fixed = (status: VerificationStatus | VerifyResult): VerifySource => {
  const result: VerifyResult = 'ok' in status ? status : { ok: true, status };
  return {
    mode: 'api',
    status: async () => result,
    sendCode: async () => result,
    confirm: async () => result,
    sendIdPhoto: async () => result,
  };
};

beforeEach(() => {
  window.history.replaceState(null, '', '/verify?returnTo=%2Fblog');
});

describe('VerifyScreen', () => {
  it('sends a code to the university email and the right code verifies', async () => {
    const user = userEvent.setup();
    const { source, institution, domain } = await withPlace();
    render(<VerifyScreen source={source} />);

    expect(
      await screen.findByRole('heading', { name: 'Use your university email' }),
    ).toBeInTheDocument();
    expect(screen.getByText(`It ends in @${domain}.`)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Use your student ID or admission letter' }),
    ).toHaveAttribute('href', '/verify/student-id?returnTo=%2Fblog');

    const field = screen.getByRole('textbox', { name: 'University email' });
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(screen.getByText('Enter your university email.')).toBeInTheDocument();
    await user.type(field, 'nakato@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(
      screen.getByText(`Use your university email, ending in @${domain}.`),
    ).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, `nakato@${domain}`);
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));

    expect(
      await screen.findByRole('heading', { name: 'Check your university email' }),
    ).toBeInTheDocument();
    expect(screen.getByText(`nakato@${domain}`)).toBeInTheDocument();
    expect(screen.getByText(/send again in \d:\d\d/)).toBeInTheDocument();

    const code = screen.getByRole('textbox', { name: 'Code' });
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(screen.getByText('Enter the 6-digit code from the email.')).toBeInTheDocument();
    await user.type(code, '111111');
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(
      await screen.findByText('That code is not right. You have 4 tries left.'),
    ).toBeInTheDocument();

    await user.clear(code);
    await user.type(code, PreviewVerifySource.CODE);
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(await screen.findByRole('heading', { name: 'You are verified' })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(institution.name))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/blog');
  });

  it('can go back to use a different email', async () => {
    const user = userEvent.setup();
    const { source, domain } = await withPlace();
    await source.sendCode(`first@${domain}`);
    render(<VerifyScreen source={source} />);

    await user.click(await screen.findByRole('button', { name: 'Use a different email' }));
    expect(screen.getByRole('textbox', { name: 'University email' })).toHaveValue(
      `first@${domain}`,
    );
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
    // Under a minute since the first code: the API's wait is explained.
    expect(
      await screen.findByText('Wait a moment before asking for another code.'),
    ).toBeInTheDocument();
  });

  it('asks for a place first, or for a log in', async () => {
    const { unmount } = render(<VerifyScreen source={new PreviewVerifySource(memory())} />);
    expect(await screen.findByRole('link', { name: 'Pick your course' })).toHaveAttribute(
      'href',
      '/place?returnTo=%2Fverify%3FreturnTo%3D%252Fblog',
    );
    unmount();

    render(<VerifyScreen source={fixed({ ok: false, problem: 'signed_out' })} />);
    expect(await screen.findByRole('heading', { name: 'Log in to verify' })).toBeInTheDocument();
  });

  it('offers the student ID when the institution has no email domain', async () => {
    render(
      <VerifyScreen
        source={fixed({
          verified: null,
          pending: null,
          institution: {
            id: 'i1',
            name: 'Kyambogo University',
            shortName: 'KYU',
            emailDomains: [],
          },
          idCheck: null,
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'Use your student ID' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Use my student ID' })).toHaveAttribute(
      'href',
      '/verify/student-id?returnTo=%2Fblog',
    );
  });

  it('says when a photo is with a moderator, and when an admission letter lapses', async () => {
    const institution = {
      id: 'i1',
      name: 'Makerere University',
      shortName: 'MAK',
      emailDomains: ['students.mak.ac.ug'],
    };
    const check = {
      id: 'c1',
      kind: 'student_id' as const,
      status: 'open' as const,
      regNumber: '24/U/1/PS',
      submittedAt: new Date('2027-02-01T08:00:00Z'),
      decidedAt: null,
      reason: null,
      note: null,
    };
    const { unmount } = render(
      <VerifyScreen
        source={fixed({ verified: null, pending: null, institution, idCheck: check })}
      />,
    );
    expect(await screen.findByText(/A moderator is checking your photo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See your student ID check' })).toHaveAttribute(
      'href',
      '/verify/student-id?returnTo=%2Fblog',
    );
    unmount();

    render(
      <VerifyScreen
        source={fixed({
          verified: {
            method: 'admission_letter',
            email: null,
            verifiedAt: new Date('2027-02-01T08:00:00Z'),
            expiresAt: new Date('2027-08-03T08:00:00Z'),
          },
          pending: null,
          institution,
          idCheck: { ...check, kind: 'admission_letter', status: 'approved' },
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'You are verified' })).toBeInTheDocument();
    expect(screen.getByText(/verifies you until/)).toHaveTextContent('3 Aug 2027');
    expect(screen.getByRole('link', { name: 'Add my student ID' })).toHaveAttribute(
      'href',
      '/verify/student-id?returnTo=%2Fblog',
    );
  });

  it('shows a retry when the API cannot be reached', async () => {
    const user = userEvent.setup();
    render(<VerifyScreen source={fixed({ ok: false, problem: 'network' })} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach Campus Hand');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('VerifyCard', () => {
  it('reminds a student with a place who is not verified, and hides otherwise', async () => {
    const { source, institution, domain } = await withPlace();
    const { unmount } = render(<VerifyCard source={source} />);
    expect(
      await screen.findByRole('heading', { name: 'Verify you are a student' }),
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(institution.name))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Verify now/ })).toHaveAttribute('href', '/verify');
    unmount();

    await source.sendCode(`nakato@${domain}`);
    await source.confirm(PreviewVerifySource.CODE);
    const verified = render(<VerifyCard source={source} />);
    await Promise.resolve();
    expect(verified.container).toBeEmptyDOMElement();
    verified.unmount();

    const noPlace = render(<VerifyCard source={new PreviewVerifySource(memory())} />);
    await Promise.resolve();
    expect(noPlace.container).toBeEmptyDOMElement();
  });

  it('says a photo is being checked instead of asking again', async () => {
    const { source } = await withPlace();
    await source.sendIdPhoto(
      {
        kind: 'student_id',
        regNumber: '24/U/1/PS',
        photo: new File(['x'], 'photo.jpg', { type: 'image/jpeg' }),
      },
      () => {},
    );
    render(<VerifyCard source={source} />);
    expect(
      await screen.findByRole('heading', { name: 'Checking your student ID' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the check' })).toHaveAttribute(
      'href',
      '/verify/student-id',
    );
  });
});
