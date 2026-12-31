import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type PlaceStore, PreviewPlaceSource } from '@/features/place/models/preview-place-source';
import { PreviewVerifySource } from '../models/preview-verify-source';
import type { IdCheck, PhotoPrep } from '../models/student-id';
import type { VerificationStatus, VerifyResult, VerifySource } from '../models/verification';
import { StudentIdScreen } from './student-id-screen';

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
  return { source: new PreviewVerifySource(store, places), institution };
}

/** Photos go through as they are (the shrinker has its own tests). */
const asIs: PhotoPrep = { prepare: async (file) => file };
const jpg = () => new File(['photo'], 'IMG_2041.jpg', { type: 'image/jpeg' });

const institution = {
  id: 'i1',
  name: 'Makerere University',
  shortName: 'MAK',
  emailDomains: ['students.mak.ac.ug'],
};

const check = (over: Partial<IdCheck> = {}): IdCheck => ({
  id: 'c1',
  kind: 'student_id',
  status: 'open',
  regNumber: '24/U/12345/PS',
  submittedAt: new Date('2027-02-01T08:00:00Z'),
  decidedAt: null,
  reason: null,
  note: null,
  ...over,
});

const status = (over: Partial<VerificationStatus> = {}): VerificationStatus => ({
  verified: null,
  pending: null,
  institution,
  idCheck: null,
  ...over,
});

function fake(
  start: VerificationStatus | VerifyResult,
  sendIdPhoto: VerifySource['sendIdPhoto'] = async () => ({ ok: false, problem: 'network' }),
): VerifySource {
  const result: VerifyResult = 'ok' in start ? start : { ok: true, status: start };
  return {
    mode: 'api',
    status: async () => result,
    sendCode: async () => result,
    confirm: async () => result,
    sendIdPhoto,
  };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/verify/student-id?returnTo=%2Fblog');
  // Vitest's own createObjectURL cannot read a jsdom File.
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  return () => {
    create.mockRestore();
    revoke.mockRestore();
  };
});

describe('StudentIdScreen', () => {
  it('checks the fields, then sends the photo to a moderator and says it is waiting', async () => {
    const user = userEvent.setup();
    const { source, institution: place } = await withPlace();
    render(<StudentIdScreen source={source} prep={asIs} />);

    expect(await screen.findByRole('heading', { name: 'Use your student ID' })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(place.name))).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Student ID card/ })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Use it instead, it is instant' })).toHaveAttribute(
      'href',
      '/verify?returnTo=%2Fblog',
    );

    await user.click(screen.getByRole('button', { name: 'Send for checking' }));
    expect(screen.getByText('Enter your registration number.')).toBeInTheDocument();
    expect(screen.getByText('Add a photo.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Registration number' })).toHaveFocus();

    await user.click(screen.getByRole('radio', { name: /Admission letter/ }));
    await user.type(screen.getByRole('textbox', { name: 'Registration number' }), '00/u/00000/ps');
    await user.upload(screen.getByLabelText('Take or choose a photo'), jpg());
    expect(await screen.findByText(/Photo ready, 1 KB/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Your photo' })).toHaveAttribute('src', 'blob:preview');
    await user.click(screen.getByRole('button', { name: 'Send for checking' }));
    expect(
      await screen.findByText('This registration number is already in use. Contact support.'),
    ).toBeInTheDocument();

    const field = screen.getByRole('textbox', { name: 'Registration number' });
    await user.clear(field);
    await user.type(field, '24/u/12345/ps');
    await user.click(screen.getByRole('button', { name: 'Send for checking' }));

    expect(
      await screen.findByRole('heading', { name: 'A moderator is checking it' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/photo of your admission letter/)).toBeInTheDocument();
    expect(screen.getByText('24/U/12345/PS')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/blog');
  });

  it('can remove a chosen photo, and shows the progress while it sends', async () => {
    const user = userEvent.setup();
    let finish: (result: VerifyResult) => void = () => {};
    const send = vi.fn<VerifySource['sendIdPhoto']>((_input, onProgress) => {
      onProgress(0.5);
      return new Promise((resolve) => (finish = resolve));
    });
    render(<StudentIdScreen source={fake(status(), send)} prep={asIs} />);

    await user.upload(await screen.findByLabelText('Take or choose a photo'), jpg());
    await user.click(screen.getByRole('button', { name: 'Remove the photo' }));
    expect(screen.getByLabelText('Take or choose a photo')).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Take or choose a photo'), jpg());

    await user.type(screen.getByRole('textbox', { name: 'Registration number' }), '24/U/1/PS');
    await user.click(screen.getByRole('button', { name: 'Send for checking' }));
    expect(screen.getByRole('button', { name: /Sending… 50%/ })).toBeDisabled();
    expect(screen.getByRole('progressbar', { name: 'Sending the photo' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
    expect(send.mock.calls[0][0]).toMatchObject({ kind: 'student_id', regNumber: '24/U/1/PS' });

    finish({ ok: false, problem: 'upload_failed' });
    expect(await screen.findByRole('alert')).toHaveTextContent('did not finish sending');
    // The photo stays, so trying again is one tap.
    expect(screen.getByText(/Photo ready/)).toBeInTheDocument();
  });

  it('asks for a new photo when the stored one is refused', async () => {
    const user = userEvent.setup();
    const source = fake(status(), async () => ({ ok: false, problem: 'photo_refused' }));
    render(<StudentIdScreen source={source} prep={asIs} />);
    await user.type(
      await screen.findByRole('textbox', { name: 'Registration number' }),
      '24/U/1/PS',
    );
    await user.upload(screen.getByLabelText('Take or choose a photo'), jpg());
    await user.click(screen.getByRole('button', { name: 'Send for checking' }));
    expect(await screen.findByText(/could not be read/)).toBeInTheDocument();
    expect(screen.getByLabelText('Take or choose a photo')).toBeInTheDocument();
  });

  it('refuses a photo that is still too large once prepared', async () => {
    const user = userEvent.setup();
    const huge: PhotoPrep = {
      prepare: async () =>
        new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'photo.jpg', { type: 'image/jpeg' }),
    };
    render(<StudentIdScreen source={fake(status())} prep={huge} />);
    await user.upload(await screen.findByLabelText('Take or choose a photo'), jpg());
    expect(await screen.findByText('The photo must be 10 MB or smaller.')).toBeInTheDocument();
  });

  it('shows a moderator’s request for a clearer photo and starts from the last details', async () => {
    render(
      <StudentIdScreen
        source={fake(
          status({
            idCheck: check({
              kind: 'admission_letter',
              status: 'changes_requested',
              reason: 'unreadable',
              note: 'Hold the letter flat in daylight.',
            }),
          }),
        )}
        prep={asIs}
      />,
    );
    expect(
      await screen.findByRole('heading', { name: 'Send a clearer photo' }),
    ).toBeInTheDocument();
    expect(screen.getByText('A moderator could not check your last photo.')).toBeInTheDocument();
    expect(screen.getByText('The photo was blurry or cut off.')).toBeInTheDocument();
    expect(
      screen.getByText('Moderator’s note: Hold the letter flat in daylight.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Registration number' })).toHaveValue(
      '24/U/12345/PS',
    );
    expect(screen.getByRole('radio', { name: /Admission letter/ })).toBeChecked();
  });

  it('says a rejected photo was not accepted', async () => {
    render(
      <StudentIdScreen
        source={fake(status({ idCheck: check({ status: 'rejected', reason: 'new-key' }) }))}
        prep={asIs}
      />,
    );
    expect(
      await screen.findByText('Your last photo of your student ID was not accepted.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Use your student ID' })).toBeInTheDocument();
  });

  it('asks a student verified by admission letter for their card before it lapses', async () => {
    const user = userEvent.setup();
    const send = vi.fn<VerifySource['sendIdPhoto']>(async () => ({
      ok: true,
      status: status({ idCheck: check() }),
    }));
    render(
      <StudentIdScreen
        source={fake(
          status({
            verified: {
              method: 'admission_letter',
              email: null,
              verifiedAt: new Date('2027-02-01T08:00:00Z'),
              expiresAt: new Date('2027-08-03T08:00:00Z'),
            },
            idCheck: check({ kind: 'admission_letter', status: 'approved' }),
          }),
          send,
        )}
        prep={asIs}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'Add your student ID' })).toBeInTheDocument();
    expect(screen.getByText(/verifies you until/)).toHaveTextContent('3 Aug 2027');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/was not accepted/)).not.toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Registration number' }), '24/U/1/PS');
    await user.upload(screen.getByLabelText('Take or choose a photo'), jpg());
    await user.click(screen.getByRole('button', { name: 'Send for checking' }));
    expect(send.mock.calls[0][0].kind).toBe('student_id');
    expect(
      await screen.findByRole('heading', { name: 'A moderator is checking it' }),
    ).toBeInTheDocument();
  });

  it('reloads when the API says the screen is out of date', async () => {
    const user = userEvent.setup();
    const statusFn = vi
      .fn<VerifySource['status']>()
      .mockResolvedValueOnce({ ok: true, status: status() })
      .mockResolvedValue({ ok: true, status: status({ idCheck: check() }) });
    const source: VerifySource = {
      ...fake(status(), async () => ({ ok: false, problem: 'check_waiting' })),
      status: statusFn,
    };
    render(<StudentIdScreen source={source} prep={asIs} />);
    await user.type(
      await screen.findByRole('textbox', { name: 'Registration number' }),
      '24/U/1/PS',
    );
    await user.upload(screen.getByLabelText('Take or choose a photo'), jpg());
    await user.click(screen.getByRole('button', { name: 'Send for checking' }));
    expect(
      await screen.findByRole('heading', { name: 'A moderator is checking it' }),
    ).toBeInTheDocument();
    expect(statusFn).toHaveBeenCalledTimes(2);
  });

  it('is done when verified, and asks for a place or a log in first', async () => {
    const verified = render(
      <StudentIdScreen
        source={fake(
          status({
            verified: {
              method: 'student_id',
              email: null,
              verifiedAt: new Date('2027-02-01T08:00:00Z'),
              expiresAt: null,
            },
          }),
        )}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'You are verified' })).toBeInTheDocument();
    expect(screen.queryByText(/verifies you until/)).not.toBeInTheDocument();
    verified.unmount();

    const noPlace = render(<StudentIdScreen source={fake(status({ institution: null }))} />);
    expect(await screen.findByRole('link', { name: 'Pick your course' })).toHaveAttribute(
      'href',
      '/place?returnTo=%2Fverify%2Fstudent-id%3FreturnTo%3D%252Fblog',
    );
    noPlace.unmount();

    const signedOut = render(
      <StudentIdScreen source={fake({ ok: false, problem: 'signed_out' })} />,
    );
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fverify%2Fstudent-id%3FreturnTo%3D%252Fblog',
    );
    signedOut.unmount();

    const user = userEvent.setup();
    render(<StudentIdScreen source={fake({ ok: false, problem: 'network' })} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach Campus Hand');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
