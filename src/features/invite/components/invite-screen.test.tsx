import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  InviteResult,
  InviteSource,
  InviteSummary,
  InviterResult,
  JoinResult,
} from '../models/invite';
import { InviteScreen } from './invite-screen';
import { InviteWelcome } from './invite-welcome';

class FakeSource implements InviteSource {
  readonly mode = 'api' as const;
  calls = 0;
  joined: string[] = [];
  joinAnswer: JoinResult = { ok: true, status: 'counted' };
  inviterAnswer: InviterResult = { ok: true, firstName: 'Sarah' };
  constructor(private readonly answers: InviteResult[]) {}
  summary(): Promise<InviteResult> {
    const answer = this.answers[Math.min(this.calls, this.answers.length - 1)];
    this.calls++;
    return Promise.resolve(answer);
  }
  join(code: string): Promise<JoinResult> {
    this.joined.push(code);
    return Promise.resolve(this.joinAnswer);
  }
  inviter(): Promise<InviterResult> {
    return Promise.resolve(this.inviterAnswer);
  }
}

const base: InviteSummary = {
  code: 'K7MZ4QPA',
  counted: 3,
  held: 1,
  waiting: 1,
  weeksEarned: 2,
  classBuilder: false,
  toNextWeek: 2,
  rules: {
    friendsPerWeek: 5,
    weekDays: 7,
    friendDays: 2,
    classBuilderFriends: 20,
    classBuilderDays: 30,
  },
  friends: [
    { firstName: 'Joan', status: 'counted', joinedAt: new Date('2026-12-18T09:00:00Z') },
    { firstName: 'Daniel', status: 'held', joinedAt: new Date('2026-12-15T09:00:00Z') },
  ],
  invitedBy: null,
  canJoin: false,
};

const ok = (over: Partial<InviteSummary> = {}): InviteResult => ({
  ok: true,
  summary: { ...base, ...over },
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('InviteScreen', () => {
  it('shows progress, the link with its message, coursemates and the rules', async () => {
    render(<InviteScreen source={new FakeSource([ok()])} />);
    const progress = await screen.findByRole('region', { name: 'Toward your next free week' });
    expect(within(progress).getByText('2 weeks earned')).toBeInTheDocument();
    expect(
      within(progress).getByRole('list', {
        name: '3 of 5 coursemates toward your next free week',
      }),
    ).toBeInTheDocument();
    expect(within(progress).getByText('Class builder: 3 of 20')).toBeInTheDocument();

    const share = screen.getByRole('region', { name: 'Share your link' });
    expect(within(share).getByText('campushand.com/i/K7MZ4QPA')).toBeInTheDocument();
    const whatsapp = within(share).getByRole('link', { name: /Share on WhatsApp/ });
    expect(whatsapp.getAttribute('href')).toContain(encodeURIComponent('/i/K7MZ4QPA'));

    const box = within(share).getByLabelText('Your message');
    await userEvent.clear(box);
    await userEvent.type(box, 'Join us');
    expect(whatsapp.getAttribute('href')).toContain(encodeURIComponent('Join us https://'));
    expect(within(share).getByText(/of 160 for SMS/)).toBeInTheDocument();

    const friends = screen.getByRole('region', { name: 'Your coursemates' });
    expect(within(friends).getByText('Counts')).toBeInTheDocument();
    expect(within(friends).getByText('Being checked')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'How it works' })).getByText(
        'Every 5 = 1 week of Pro free',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Got an invite code?' })).toBeNull();
  });

  it('copies the link', async () => {
    const user = userEvent.setup();
    render(<InviteScreen source={new FakeSource([ok()])} />);
    await user.click(await screen.findByRole('button', { name: 'Copy' }));
    expect(await navigator.clipboard.readText()).toBe('https://campushand.com/i/K7MZ4QPA');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('lets a new account type a code, then shows who invited them', async () => {
    const source = new FakeSource([
      ok({ canJoin: true }),
      ok({ canJoin: false, invitedBy: { firstName: 'Sarah' } }),
    ]);
    source.joinAnswer = { ok: true, status: 'joined' };
    render(<InviteScreen source={source} />);
    const panel = await screen.findByRole('region', { name: 'Got an invite code?' });
    await userEvent.type(within(panel).getByRole('textbox'), 'ab');
    await userEvent.click(within(panel).getByRole('button', { name: 'Use code' }));
    expect(within(panel).getByRole('status')).toHaveTextContent('could not find that code');
    expect(source.joined).toEqual([]);

    await userEvent.clear(within(panel).getByRole('textbox'));
    await userEvent.type(within(panel).getByRole('textbox'), 'abcd-1234');
    await userEvent.click(within(panel).getByRole('button', { name: 'Use code' }));
    expect(source.joined).toEqual(['abcd-1234']);
    expect(await screen.findByText(/Confirm your email or phone/)).toBeInTheDocument();
    expect(
      await screen.findByText('invited you to Campus Hand.', { exact: false }),
    ).toBeInTheDocument();
  });

  it('offers the code from an invite link and shows refusals', async () => {
    window.history.replaceState(null, '', '/invite?code=abcd1234');
    const source = new FakeSource([ok({ canJoin: true })]);
    source.joinAnswer = { ok: false, problem: 'too_old' };
    render(<InviteScreen source={source} />);
    const panel = await screen.findByRole('region', { name: 'Sarah invited you' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Use the invite' }));
    expect(source.joined).toEqual(['ABCD1234']);
    expect(within(panel).getByRole('status')).toHaveTextContent('new accounts only');
  });

  it('notices a student opening their own link', async () => {
    window.history.replaceState(null, '', '/invite?code=K7MZ4QPA');
    render(<InviteScreen source={new FakeSource([ok({ canJoin: true })])} />);
    expect(await screen.findByText(/That link is your own/)).toBeInTheDocument();
  });

  it('says when rewards are paused', async () => {
    render(<InviteScreen source={new FakeSource([ok({ rules: null })])} />);
    expect(await screen.findByText(/paused right now/)).toBeInTheDocument();
    expect(screen.getByText('Earn free Pro')).toBeInTheDocument();
  });

  it('asks a signed-out visitor to join, keeping the invite code', async () => {
    window.history.replaceState(null, '', '/invite?code=abcd1234');
    render(<InviteScreen source={new FakeSource([{ ok: false, problem: 'signed_out' }])} />);
    expect(await screen.findByRole('link', { name: 'Join free' })).toHaveAttribute(
      'href',
      `/signup?returnTo=${encodeURIComponent('/invite?code=ABCD1234')}`,
    );
  });

  it('offers to try again after a network failure', async () => {
    const source = new FakeSource([{ ok: false, problem: 'network' }, ok()]);
    render(<InviteScreen source={source} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Share your link' })).toBeInTheDocument();
  });
});

describe('InviteWelcome', () => {
  it('names the inviter and sends the friend to join with the code', async () => {
    render(<InviteWelcome code="k7mz4qpa" source={new FakeSource([ok()])} />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sarah invited you to Campus Hand' }),
    ).toBeInTheDocument();
    const next = encodeURIComponent('/invite?code=K7MZ4QPA');
    expect(screen.getByRole('link', { name: 'Join free with Sarah’s invite' })).toHaveAttribute(
      'href',
      `/signup?returnTo=${next}`,
    );
    expect(screen.getByRole('link', { name: 'I already have an account' })).toHaveAttribute(
      'href',
      `/login?returnTo=${next}`,
    );
  });

  it('explains a link that does not work, and retries after a network failure', async () => {
    const missing = new FakeSource([ok()]);
    missing.inviterAnswer = { ok: false, problem: 'not_found' };
    const { unmount } = render(<InviteWelcome code="NOPE1234" source={missing} />);
    expect(
      await screen.findByRole('heading', { name: 'This invite link does not work' }),
    ).toBeInTheDocument();
    unmount();

    const down = new FakeSource([ok()]);
    down.inviterAnswer = { ok: false, problem: 'network' };
    render(<InviteWelcome code="ABCD1234" source={down} />);
    await screen.findByRole('alert');
    down.inviterAnswer = { ok: true, firstName: 'Sarah' };
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Sarah invited you to Campus Hand')).toBeInTheDocument();
  });
});
