import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSourceContext } from '@/features/auth/components/account-context';
import { Account, type AccountSource } from '@/features/auth/models/account';
import { PreviewCatalogueSource } from '@/features/catalogue/models/preview-catalogue-source';
import type { Placement } from '../models/placement';
import { DeviceClaimStore } from '../models/device-claim';
import { PreviewUploadSource } from '../models/preview-upload-source';
import type {
  AppealResult,
  ClaimResult,
  MyUpload,
  SendResult,
  UploaderMode,
  UploadSource,
  UploadValues,
  UploadNameCard,
} from '../models/upload';
import { DeviceClaimSync } from './device-claim-sync';
import { movedMessage, MyUploadsPanel } from './my-uploads-panel';
import { MyUploads, SharingABook } from './upload-rail';
import { UploadForm } from './upload-form';

const profile: Placement = {
  institutionSlug: 'sample',
  programmeId: 'bscs',
  year: 2,
  semester: 1,
  courseUnitId: '',
  topicId: '',
};

function setup(mode: 'member' | 'guest') {
  const user = userEvent.setup();
  render(
    <UploadForm
      mode={mode}
      profile={mode === 'member' ? profile : null}
      currentYear={2026}
      catalogue={new PreviewCatalogueSource()}
      source={new PreviewUploadSource(0, 2)}
    />,
  );
  return user;
}

const pdf = () => new File(['x'.repeat(2048)], 'avl-rotations.pdf', { type: 'application/pdf' });

describe('UploadForm (signed in)', () => {
  it('starts from the profile, then sends a complete upload for review', async () => {
    const user = setup('member');
    expect(await screen.findByRole('option', { name: 'BSc Computer Science' })).toBeInTheDocument();
    expect(screen.getByLabelText('Course (programme)')).toHaveValue('bscs');
    expect(screen.getAllByText('From your profile')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: 'Year 2' })).toHaveAttribute('aria-checked', 'true');

    await user.upload(screen.getByLabelText(/Choose a file/), pdf());
    expect(screen.getByText(/Ready to send/)).toBeInTheDocument();

    await screen.findByRole('option', { name: /CSC 2100/ });
    await user.selectOptions(screen.getByLabelText('Course unit'), 'csc-2100');
    expect(screen.getByText('Year 2, Semester 1 course units')).toBeInTheDocument();
    await screen.findByRole('option', { name: /Trees and binary search trees/ });
    await user.selectOptions(screen.getByLabelText(/Topic/), 'csc-2100-t4');

    await user.click(screen.getByRole('radio', { name: 'Lecture notes' }));
    await user.type(screen.getByLabelText('Title'), 'AVL rotations, worked examples');
    expect(screen.getByText(/Every upload shows under Your uploads/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /my own notes/ }));
    await user.click(screen.getByRole('button', { name: 'Send for review' }));

    const sent = await screen.findByRole('status');
    expect(within(sent).getByRole('heading', { name: 'Sent for review' })).toHaveFocus();
    expect(within(sent).getByText(/Reference: UP-M/)).toBeInTheDocument();

    await user.click(within(sent).getByRole('button', { name: 'Upload another' }));
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getByLabelText('Course (programme)')).toHaveValue('bscs');
  });

  it('lists what needs fixing and moves focus to the first problem', async () => {
    const user = setup('member');
    await screen.findByRole('option', { name: 'BSc Computer Science' });
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(screen.getByRole('alert')).toHaveTextContent('5 things need fixing');
    expect(screen.getByLabelText(/Choose a file/)).toHaveFocus();
    expect(screen.getByText('Choose the course unit.')).toBeInTheDocument();
    expect(screen.getByText('Choose what it is.')).toBeInTheDocument();
  });

  it('rejects a file it cannot show and lets it be removed', async () => {
    setup('member');
    // A student can still pick "All files" in the browser's file dialog.
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(
      screen.getByLabelText(/Choose a file/),
      new File(['x'], 'setup.exe', { type: 'application/octet-stream' }),
    );
    expect(screen.getByText(/Choose a PDF, Word or PowerPoint file/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove setup.exe' }));
    expect(screen.getByLabelText(/Choose a file/)).toBeInTheDocument();
  });

  it('asks for the exam on a past paper', async () => {
    const user = setup('member');
    await user.click(screen.getByRole('radio', { name: 'Past paper' }));
    expect(screen.getByText(/Leaked or “predicted” papers are removed/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '2017' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '2027' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Exam'), 'Supplementary exam');
    expect(screen.getByLabelText('Exam')).toHaveValue('Supplementary exam');
  });
});

describe('UploadForm (guest)', () => {
  it('unlocks the pickers in order', async () => {
    const user = setup('guest');
    expect(screen.getByLabelText('Course (programme)')).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Year 1' })).toBeDisabled();
    expect(screen.queryByText('From your profile')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tell us your university' })).toHaveAttribute(
      'href',
      '/universities',
    );

    await screen.findByRole('option', { name: 'Makerere University' });
    await user.selectOptions(screen.getByLabelText('University'), 'sample');
    await screen.findByRole('option', { name: 'BSc Computer Science' });
    await user.selectOptions(screen.getByLabelText('Course (programme)'), 'bscs');
    // A three-year programme offers three years.
    expect(screen.getAllByRole('radio', { name: /^Year \d$/ })).toHaveLength(3);
    expect(screen.getByLabelText('Course unit')).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Year 2' }));
    await user.click(screen.getByRole('radio', { name: 'Semester 1' }));
    expect(screen.getByLabelText('Course unit')).toBeEnabled();

    // Changing the university clears everything after it.
    await user.selectOptions(screen.getByLabelText('University'), '');
    expect(screen.getByLabelText('Course (programme)')).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Year 2' })).toHaveAttribute('aria-checked', 'false');
  });

  it('checks the optional contact and shows the sign-up nudge', async () => {
    const user = setup('guest');
    expect(screen.queryByText(/Earn points/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up free' })).toHaveAttribute('href', '/signup');
    await user.type(screen.getByLabelText('Phone or email'), 'tomorrow');
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(screen.getByText(/Enter an email or a phone number/)).toBeInTheDocument();
    expect(screen.getByText('Confirm you have the right to share this file.')).toBeInTheDocument();
  });

  it('lists a book on the reading list without a file', async () => {
    const user = setup('guest');
    await user.click(screen.getByRole('radio', { name: 'Book' }));
    expect(screen.getByRole('radio', { name: /No, list it as a resource/ })).toBeChecked();
    expect(screen.queryByLabelText(/Choose a file/)).not.toBeInTheDocument();

    const details = screen.getByRole('region', { name: 'Book details' });
    await user.type(
      within(details).getByLabelText('Title'),
      'Data Structures and Algorithms in Java',
    );
    await user.type(within(details).getByLabelText('Author(s)'), 'Goodrich and Tamassia');
    await user.type(within(details).getByLabelText('Edition and year'), '6th, 2014');
    await user.click(within(details).getByRole('button', { name: 'University library' }));
    await user.type(
      within(details).getByLabelText('Library and shelf number'),
      'Main Library, QA76',
    );

    const preview = screen.getByRole('article', { name: 'Reading list entry' });
    expect(preview).toHaveTextContent('Data Structures and Algorithms in Java');
    expect(preview).toHaveTextContent('Main Library, QA76');

    await screen.findByRole('option', { name: 'Makerere University' });
    await user.selectOptions(screen.getByLabelText('University'), 'sample');
    await screen.findByRole('option', { name: 'BSc Computer Science' });
    await user.selectOptions(screen.getByLabelText('Course (programme)'), 'bscs');
    await user.click(screen.getByRole('radio', { name: 'Year 2' }));
    await user.click(screen.getByRole('radio', { name: 'Semester 1' }));
    await screen.findByRole('option', { name: /CSC 2100/ });
    await user.selectOptions(screen.getByLabelText('Course unit'), 'csc-2100');

    await user.click(screen.getByRole('button', { name: 'Add to the reading list' }));
    const sent = await screen.findByRole('status');
    expect(
      within(sent).getByRole('heading', { name: 'Added to the reading list' }),
    ).toBeInTheDocument();
    expect(within(sent).getByText(/Reference: RL-G/)).toBeInTheDocument();
    expect(within(sent).getByText('K7QM-3XPA')).toBeInTheDocument();
    expect(within(sent).getByRole('link', { name: 'Sign up free' })).toHaveAttribute(
      'href',
      '/signup',
    );
    expect(within(sent).getByRole('link', { name: 'Back to Campus Hand' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('treats a shareable book as an ordinary upload', async () => {
    const user = setup('guest');
    await user.click(screen.getByRole('radio', { name: 'Book' }));
    await user.click(screen.getByRole('radio', { name: /Yes, I can share it/ }));
    expect(screen.getByLabelText(/Choose a file/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send for review' })).toBeInTheDocument();
  });
});

describe('upload rail', () => {
  it('shows each upload’s status and the moderator’s note', async () => {
    render(
      <>
        <MyUploads uploads={await new PreviewUploadSource(0).myUploads()} />
        <SharingABook />
      </>,
    );
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('In review')).toBeInTheDocument();
    expect(screen.getByText('Changes asked')).toBeInTheDocument();
    expect(screen.getByText(/Page 3 is blurry/)).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Sharing a book?' })).toBeInTheDocument();
  });

  it('says when there are no uploads yet', () => {
    render(<MyUploads uploads={[]} />);
    expect(screen.getByText(/Your first upload shows here/)).toBeInTheDocument();
  });
});

/** An upload source whose answers each test sets. */
class FakeSource implements UploadSource {
  mode: 'api' | 'preview' = 'api';
  sendResult: SendResult = { ok: true, reference: 'UP-1', claimCode: null };
  uploads: MyUpload[] | null = [];
  claimResults: ClaimResult[] = [];
  appealResults: AppealResult[] = [];
  card: UploadNameCard | null = null;
  readonly send = vi.fn(
    async (
      _values: UploadValues,
      _mode: UploaderMode,
      _file: Blob | null,
      onProgress: (share: number) => void,
    ) => {
      onProgress(0.5);
      return this.sendResult;
    },
  );
  readonly myUploads = vi.fn(async () => this.uploads);
  readonly nameCard = vi.fn(async () => this.card);
  readonly appeal = vi.fn<UploadSource['appeal']>(
    async () => this.appealResults.shift() ?? { ok: false, problem: 'network' },
  );
  readonly claim = vi.fn<UploadSource['claim']>(
    async () => this.claimResults.shift() ?? { ok: false, problem: 'network' },
  );
}

async function fillMember(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('option', { name: 'BSc Computer Science' });
  await user.upload(screen.getByLabelText(/Choose a file/), pdf());
  await screen.findByRole('option', { name: /CSC 2100/ });
  await user.selectOptions(screen.getByLabelText('Course unit'), 'csc-2100');
  await user.click(screen.getByRole('radio', { name: 'Lecture notes' }));
  await user.type(screen.getByLabelText('Title'), 'AVL rotations');
  await user.click(screen.getByRole('checkbox', { name: /my own notes/ }));
}

function renderMember(source: FakeSource, account: Account | null = null) {
  const accounts: AccountSource = { current: async () => account };
  render(
    <AccountSourceContext.Provider value={accounts}>
      <UploadForm
        mode="member"
        profile={profile}
        currentYear={2026}
        catalogue={new PreviewCatalogueSource()}
        source={source}
      />
    </AccountSourceContext.Provider>,
  );
}

describe('UploadForm through the API', () => {
  const someone = new Account('u1', 'Nakato Sarah', 'nakato@example.com', true);

  it('asks a signed-out student to log in or share without an account', async () => {
    renderMember(new FakeSource());
    expect(await screen.findByRole('heading', { name: 'Log in to upload' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fupload',
    );
    expect(screen.getByRole('link', { name: 'Share without an account' })).toHaveAttribute(
      'href',
      '/upload/guest',
    );
  });

  it('sends the chosen file and explains when it fails', async () => {
    const user = userEvent.setup();
    const source = new FakeSource();
    source.sendResult = { ok: false, problem: 'uploads_off' };
    renderMember(source, someone);
    await fillMember(user);
    await user.click(screen.getByRole('button', { name: 'Send for review' }));

    expect(await screen.findByText(/Uploads are switched off/)).toBeInTheDocument();
    const [, mode, file] = source.send.mock.calls[0];
    expect(mode).toBe('member');
    expect(file).toBeInstanceOf(File);
    // The form is kept, ready to send again.
    expect(screen.getByLabelText('Title')).toHaveValue('AVL rotations');
    expect(screen.getByText(/Ready to send/)).toBeInTheDocument();

    source.sendResult = {
      ok: false,
      problem: 'invalid',
      fieldErrors: { title: 'Give it a title students will recognise.' },
    };
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(await screen.findByText('Give it a title students will recognise.')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveFocus();

    source.sendResult = { ok: false, problem: 'invalid' };
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(await screen.findByText(/could not reach Campus Hand/)).toBeInTheDocument();

    source.sendResult = { ok: true, reference: 'UP-3F9A1C2B', claimCode: null };
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(await screen.findByText('Reference: UP-3F9A1C2B')).toBeInTheDocument();
    expect(screen.queryByText('Your claim code')).not.toBeInTheDocument();
  });

  it('offers "Show my name", previews it, and keeps the choice for the next upload', async () => {
    const user = userEvent.setup();
    const source = new FakeSource();
    source.card = {
      name: 'Sarah N.',
      programme: 'Bachelor of Science in Computer Science',
      yearOfStudy: 2,
      showName: false,
    };
    renderMember(source, someone);
    const box = await screen.findByRole('checkbox', { name: 'Show my name on this upload' });
    expect(box).not.toBeChecked();
    expect(await screen.findByText('Sarah N., BSc Computer Science, Year 2')).toBeInTheDocument();
    expect(screen.getByText(/Shared by a student/)).toBeInTheDocument();

    await fillMember(user);
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    await screen.findByText('Reference: UP-1');
    expect(source.send.mock.calls[0][0].showName).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Upload another' }));
    expect(screen.getByRole('checkbox', { name: 'Show my name on this upload' })).toBeChecked();
  });

  it('starts the box as the last upload left it', async () => {
    const source = new FakeSource();
    source.card = { name: 'Sarah N.', programme: null, yearOfStudy: null, showName: true };
    renderMember(source, someone);
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Show my name on this upload' })).toBeChecked(),
    );
  });
});

describe('Your uploads panel', () => {
  beforeEach(() => localStorage.clear());

  it('first moves this device’s visitor uploads into the account, then lists them', async () => {
    localStorage.setItem(
      DeviceClaimStore.KEY,
      JSON.stringify({ token: 'device-token', code: 'K7QM-3XPA' }),
    );
    const source = new FakeSource();
    source.claimResults = [{ ok: true, claimed: 1 }];
    source.uploads = [{ id: 'a', title: 'Deadlocks', detail: 'CSC 2104', status: 'sending' }];
    render(<MyUploadsPanel source={source} />);
    expect(screen.getByText(/Loading your uploads/)).toBeInTheDocument();
    expect(await screen.findByText('Deadlocks')).toBeInTheDocument();
    expect(screen.getByText('Sending')).toBeInTheDocument();
    expect(source.claim).toHaveBeenCalledWith({ token: 'device-token' });
    expect(localStorage.getItem(DeviceClaimStore.KEY)).toBeNull();
  });

  it('asks a signed-out visitor to log in', async () => {
    const source = new FakeSource();
    source.uploads = null;
    render(<MyUploadsPanel source={source} />);
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fupload',
    );
    expect(source.claim).not.toHaveBeenCalled();
  });

  it('claims uploads with a code typed here', async () => {
    const user = userEvent.setup();
    const source = new FakeSource();
    source.claimResults = [
      { ok: false, problem: 'not_found' },
      { ok: true, claimed: 2 },
      { ok: true, claimed: 0 },
    ];
    render(<MyUploadsPanel source={source} />);
    await screen.findByText(/Nothing yet/);
    const field = screen.getByLabelText('Claim code');
    const claim = screen.getByRole('button', { name: 'Claim' });

    await user.type(field, 'abc');
    await user.click(claim);
    expect(screen.getByText(/8 letters and digits/)).toBeInTheDocument();
    expect(source.claim).not.toHaveBeenCalled();

    await user.clear(field);
    await user.type(field, 'k7qm 3xpa');
    await user.click(claim);
    expect(await screen.findByText(/That code is not right/)).toBeInTheDocument();
    expect(source.claim).toHaveBeenLastCalledWith({ code: 'K7QM-3XPA' });

    await user.click(claim);
    expect(await screen.findByText('Moved 2 uploads into your account.')).toBeInTheDocument();
    expect(field).toHaveValue('');
    // The list is read again after uploads moved.
    await vi.waitFor(() => expect(source.myUploads).toHaveBeenCalledTimes(2));

    await user.type(field, 'K7QM-3XPA');
    await user.click(claim);
    expect(await screen.findByText(/already in your account/)).toBeInTheDocument();
  });

  it('appeals a rejection once, then shows the answer', async () => {
    const user = userEvent.setup();
    const source = new FakeSource();
    source.uploads = [
      { id: 'a', title: 'Trees', detail: 'CSC 2100', status: 'rejected', canAppeal: true },
      {
        id: 'b',
        title: 'Graphs',
        detail: 'CSC 2100',
        status: 'live',
        appeal: { status: 'reversed', note: 'Your notes are your own work.' },
      },
    ];
    source.appealResults = [{ ok: false, problem: 'closed' }, { ok: true }];
    render(<MyUploadsPanel source={source} />);
    expect(await screen.findByText('Appeal accepted.')).toBeInTheDocument();
    expect(screen.getByText(/your notes are your own work/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /appeal this decision/i })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Appeal this decision on Trees' }));
    const field = screen.getByLabelText('Why should we look again?');
    await user.type(field, 'Wrong');
    await user.click(screen.getByRole('button', { name: 'Send appeal' }));
    expect(screen.getByText(/sentence or two/)).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(source.appeal).not.toHaveBeenCalled();

    await user.type(field, ': this is a different lecture.');
    await user.click(screen.getByRole('button', { name: 'Send appeal' }));
    expect(await screen.findByText(/can’t be appealed any more/)).toBeInTheDocument();

    source.uploads = [{ ...source.uploads[0]!, canAppeal: false, appeal: { status: 'open' } }];
    await user.click(screen.getByRole('button', { name: 'Send appeal' }));
    expect(source.appeal).toHaveBeenLastCalledWith('a', 'Wrong: this is a different lecture.');
    expect(await screen.findByText(/Appeal sent/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /appeal this decision/i })).toBeNull();
  });

  it('closes the appeal form on cancel', async () => {
    const user = userEvent.setup();
    const source = new FakeSource();
    source.uploads = [
      { id: 'a', title: 'Trees', detail: 'CSC 2100', status: 'removed', canAppeal: true },
    ];
    render(<MyUploadsPanel source={source} />);
    await user.click(await screen.findByRole('button', { name: /appeal this decision/i }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Why should we look again?')).toBeNull();
  });

  it('words the count', () => {
    expect(movedMessage(1)).toBe('Moved one upload into your account.');
  });
});

describe('DeviceClaimSync', () => {
  it('does nothing without a waiting claim', () => {
    localStorage.clear();
    const { container } = render(<DeviceClaimSync />);
    expect(container).toBeEmptyDOMElement();
  });

  it('leaves a waiting claim alone in preview mode', async () => {
    localStorage.setItem(DeviceClaimStore.KEY, JSON.stringify({ token: 't', code: 'c' }));
    render(<DeviceClaimSync />);
    await vi.dynamicImportSettled();
    expect(localStorage.getItem(DeviceClaimStore.KEY)).not.toBeNull();
    localStorage.clear();
  });
});
