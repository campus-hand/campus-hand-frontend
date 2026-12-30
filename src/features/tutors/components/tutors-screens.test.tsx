import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PREVIEW_TUTORS, PreviewTutorSource } from '../models/preview-tutor-source';
import type { MyTutorProfile, ReceivedRequest, TutorSource } from '../models/tutoring';
import { ApplyScreen } from './apply-screen';
import { MyTutoringScreen } from './my-tutoring-screen';
import { RequestForm } from './request-form';
import { TutorProfileScreen } from './tutor-profile-screen';
import { TutorsScreen } from './tutors-screen';

const NOW = Date.parse('2026-12-20T09:00:00Z');
const HOUR = 3_600_000;
const [brian, kato] = PREVIEW_TUTORS;
const units = [
  { code: 'CSC 2100', title: 'Data Structures and Algorithms' },
  { code: 'CSC 2104', title: 'Operating Systems' },
];

describe('TutorsScreen', () => {
  it('lists tutors without prices and filters them', async () => {
    const user = userEvent.setup();
    render(
      <TutorsScreen units={units} initialUnitCode="CSC 2100" source={new PreviewTutorSource(0)} />,
    );
    expect(await screen.findByText('3 tutors for Data Structures and Algorithms')).toBeVisible();
    expect(screen.queryByText(/UGX/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Graduates' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 tutor for');
    expect(screen.getByRole('heading', { level: 2, name: 'Kato Joseph' })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Course unit' }), '');
    await user.click(screen.getByRole('button', { name: 'Online' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 tutor for your course units');
    await user.click(screen.getByRole('button', { name: 'Graduates' }));
    await user.click(screen.getByRole('button', { name: 'Senior students' }));
    await user.click(screen.getByRole('button', { name: 'Online' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Course unit' }), 'CSC 2104');
    expect(screen.getByText('No tutors match yet')).toBeInTheDocument();
  });

  it('says why the list did not load, and loads again', async () => {
    const user = userEvent.setup();
    const list = vi
      .fn<TutorSource['list']>()
      .mockResolvedValueOnce({ ok: false, problem: 'network' })
      .mockResolvedValueOnce({ ok: true, value: [brian] });
    render(
      <TutorsScreen
        units={units}
        initialUnitCode=""
        source={{ ...new PreviewTutorSource(0), list } as unknown as TutorSource}
      />,
    );
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1 tutor for your course units')).toBeInTheDocument();
  });
});

describe('RequestForm', () => {
  it('needs a message and a time, then sends the request', async () => {
    const user = userEvent.setup();
    const source = new PreviewTutorSource(0);
    render(<RequestForm tutor={brian} unitCode="CSC 1202" source={source} />);
    expect(screen.getByRole('combobox', { name: 'Which course unit?' })).toHaveValue('csc-1202');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByText(/Say what you need help with/)).toBeInTheDocument();
    expect(screen.getByText(/at least one time/)).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: 'What do you need help with?' }),
      'Recursion before the test',
    );
    await user.type(screen.getByRole('textbox', { name: 'Time 1' }), 'Saturday morning');
    await user.click(screen.getByRole('button', { name: 'Add another time' }));
    await user.click(screen.getByRole('button', { name: 'Add another time' }));
    expect(screen.queryByRole('button', { name: 'Add another time' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Remove time 3' }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    const sent = await screen.findByRole('status');
    expect(within(sent).getByRole('heading', { name: 'Request sent' })).toBeInTheDocument();
    expect(sent).toHaveTextContent('Brian has 48 hours to answer');
    const mine = await source.sent();
    expect(mine.ok && mine.value[0].preferredTimes).toEqual(['Saturday morning']);
  });

  it('points to verification when the API asks for it, and to nothing for a paused tutor', async () => {
    const user = userEvent.setup();
    const source = {
      sendRequest: async () => ({ ok: false, problem: 'verify_required' }),
    } as unknown as TutorSource;
    const { unmount } = render(<RequestForm tutor={kato} unitCode="" source={source} />);
    await user.type(screen.getByRole('textbox', { name: /help with/ }), 'Operating systems help');
    await user.type(screen.getByRole('textbox', { name: 'Time 1' }), 'Evenings');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('link', { name: 'Verify now' })).toHaveAttribute(
      'href',
      '/verify',
    );
    unmount();

    render(<RequestForm tutor={{ ...kato, takingRequests: false }} unitCode="" source={source} />);
    expect(screen.getByText(/not taking requests/)).toBeInTheDocument();
  });
});

describe('TutorProfileScreen', () => {
  it('shows the profile, hours as a guide, and the request form', async () => {
    render(
      <TutorProfileScreen
        id="brian-okello"
        unitCodes={['CSC 2100']}
        source={new PreviewTutorSource(0)}
      />,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Brian Okello' })).toBeVisible();
    expect(screen.getByText('A in CSC 2100')).toBeInTheDocument();
    expect(screen.getByText('Mon: 4:00 pm to 7:00 pm')).toBeInTheDocument();
    expect(screen.getByText('In person or online')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Which course unit?' })).toHaveValue('csc-2100');
  });

  it('says when the tutor is not there', async () => {
    render(<TutorProfileScreen id="nobody" unitCodes={[]} source={new PreviewTutorSource(0)} />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'We can’t find that tutor' }),
    ).toBeInTheDocument();
  });
});

describe('MyTutoringScreen', () => {
  it('shows the accepted tutor’s WhatsApp, rates them, and cancels a waiting request', async () => {
    const user = userEvent.setup();
    const source = new PreviewTutorSource(0, () => NOW);
    await source.sendRequest('kato-joseph', {
      courseUnitId: 'csc-2104',
      message: 'Help with scheduling',
      preferredTimes: ['Tuesday'],
    });
    render(<MyTutoringScreen source={source} nowMs={NOW} />);
    expect(await screen.findByRole('link', { name: 'WhatsApp Brian Okello' })).toHaveAttribute(
      'href',
      'https://wa.me/256772000111',
    );
    expect(screen.getByText('Waiting for an answer')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel request' }));
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Send rating' })).toBeDisabled();
    await user.click(screen.getByText('4 stars'));
    await user.type(screen.getByRole('textbox', { name: /Anything to say/ }), 'Clear');
    await user.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(await screen.findByText('You rated 4 of 5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Apply to tutor' })).toBeInTheDocument();
  });

  it('lets a tutor accept or decline requests and edit their profile', async () => {
    const user = userEvent.setup();
    const profile: MyTutorProfile = {
      ...brian,
      headline: null,
      whatsapp: null,
      phone: null,
      paused: false,
    };
    const waiting: ReceivedRequest = {
      id: 'q1',
      status: 'open',
      unit: { id: 'csc-2100', code: 'CSC 2100', title: 'DS' },
      message: 'Trees please',
      preferredTimes: ['Friday'],
      createdAt: new Date(NOW - HOUR),
      expiresAt: new Date(NOW + 47 * HOUR),
      declineReason: null,
      rating: null,
      student: { name: 'Nambi Rose', programme: 'BSc CS, Year 1' },
    };
    const updateProfile = vi.fn<TutorSource['updateProfile']>(async (changes) => ({
      ok: true,
      value: { ...profile, ...changes } as MyTutorProfile,
    }));
    const source = {
      ...new PreviewTutorSource(0),
      sent: async () => ({ ok: true, value: [] }),
      mine: async () => ({ ok: true, value: { profile, application: null } }),
      received: async () => ({ ok: true, value: [waiting, { ...waiting, id: 'q2' }] }),
      accept: async () => ({ ok: true, value: { ...waiting, status: 'accepted' } }),
      decline: async (_id: string, reason: string) => ({
        ok: true,
        value: { ...waiting, id: 'q2', status: 'declined', declineReason: reason },
      }),
      updateProfile,
    } as unknown as TutorSource;
    render(<MyTutoringScreen source={source} nowMs={NOW} />);
    const accept = await screen.findAllByRole('button', { name: 'Accept and share my contact' });
    await user.click(accept[0]);
    expect(await screen.findByText('Accepted')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await user.selectOptions(screen.getByRole('combobox', { name: /Why not/ }), 'full');
    await user.click(screen.getByRole('button', { name: 'Decline request' }));
    expect(await screen.findByText('Declined')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'WhatsApp number' }), '0772 000111');
    await user.click(screen.getByRole('button', { name: 'Add a time' }));
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(updateProfile).toHaveBeenCalledWith(
      expect.objectContaining({ whatsapp: '0772 000111', paused: false }),
    );
    expect(updateProfile.mock.calls[0][0].weeklyHours).toHaveLength(4);

    await user.click(screen.getByRole('checkbox', { name: 'Online' }));
    await user.click(screen.getByRole('checkbox', { name: 'In person' }));
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(screen.getByText('Choose in person, online or both.')).toBeInTheDocument();
  });
});

describe('ApplyScreen', () => {
  const programme = [
    { id: 'u1', code: 'CSC 1100', title: 'Programming 1', yearOfStudy: 1 },
    { id: 'u2', code: 'CSC 2100', title: 'Data Structures', yearOfStudy: 2 },
  ];

  it('sends a senior student’s units, grades and results slip', async () => {
    const user = userEvent.setup();
    const apply = vi.fn<TutorSource['apply']>(async () => ({
      ok: true,
      value: { id: 'a1', kind: 'student', status: 'open', units: [], reason: null, note: null },
    }));
    render(<ApplyScreen units={programme} source={{ apply } as unknown as TutorSource} />);
    await user.click(screen.getByRole('button', { name: 'Send application' }));
    expect(screen.getByText('Choose at least one course unit.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /CSC 1100/ }));
    await user.type(screen.getByRole('textbox', { name: 'Your grade in CSC 1100' }), 'A');
    const slip = new File(['%PDF'], 'slip.pdf', { type: 'application/pdf' });
    await user.upload(screen.getByLabelText('Results slip'), slip);
    await user.click(screen.getByRole('button', { name: 'Send application' }));
    expect(await screen.findByRole('heading', { name: 'Application sent' })).toBeInTheDocument();
    expect(apply).toHaveBeenCalledWith({
      kind: 'student',
      units: [{ courseUnitId: 'u1', grade: 'A' }],
      files: [{ kind: 'results_slip', file: slip }],
    });
  });

  it('asks external tutors for an ID and a degree, and says why it failed', async () => {
    const user = userEvent.setup();
    const apply = vi.fn<TutorSource['apply']>(async () => ({
      ok: false,
      problem: 'confirm_account',
    }));
    render(<ApplyScreen units={[]} source={{ apply } as unknown as TutorSource} />);
    expect(screen.getByText(/could not load your programme/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /I finished my studies/ }));
    expect(screen.getByLabelText('National ID')).toBeInTheDocument();
    expect(screen.getByLabelText('Degree or diploma')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send application' }));
    expect(screen.getByText(/Say what you studied/)).toBeInTheDocument();
    expect(apply).not.toHaveBeenCalled();
  });
});
