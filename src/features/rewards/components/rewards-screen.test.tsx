import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { RewardsResult, RewardsSource } from '../models/rewards';
import { RewardsScreen } from './rewards-screen';

class FakeSource implements RewardsSource {
  readonly mode = 'api' as const;
  calls = 0;
  constructor(private readonly answers: RewardsResult[]) {}
  summary(): Promise<RewardsResult> {
    const answer = this.answers[Math.min(this.calls, this.answers.length - 1)];
    this.calls++;
    return Promise.resolve(answer);
  }
}

const d = (iso: string) => new Date(iso);

const full: RewardsResult = {
  ok: true,
  summary: {
    available: 40,
    pending: 30,
    week: { earned: 100, cap: 100 },
    history: [
      {
        id: 'e2',
        amount: 30,
        reason: 'upload_approved',
        resource: { id: 'r2', title: 'Lecture 5: Trees' },
        earnedAt: d('2026-12-10T09:00:00Z'),
        availableAt: d('2026-12-17T09:00:00Z'),
        expiresAt: d('2027-12-10T09:00:00Z'),
        state: 'pending',
        cappedFrom: null,
      },
      {
        id: 'e1',
        amount: -12,
        reason: 'takedown',
        resource: { id: 'r1', title: 'Week 3 tutorial' },
        earnedAt: d('2026-12-01T09:00:00Z'),
        availableAt: d('2026-12-08T09:00:00Z'),
        expiresAt: d('2027-11-28T09:00:00Z'),
        state: 'available',
        cappedFrom: null,
      },
    ],
    badges: [{ badge: 'helper', awardedAt: d('2026-11-28T09:00:00Z') }],
  },
};

describe('RewardsScreen', () => {
  it('shows points ready and waiting, the weekly limit, history and badges', async () => {
    render(<RewardsScreen source={new FakeSource([full])} />);
    expect(await screen.findByText('points ready')).toBeVisible();
    expect(screen.getByText('40')).toBeVisible();
    expect(screen.getByText('waiting')).toBeVisible();
    expect(
      screen.getByRole('progressbar', { name: '100 of 100 points this week' }),
    ).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText(/The limit is reached/)).toBeVisible();

    const history = screen.getByRole('region', { name: 'Points history' });
    const rows = within(history).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Lecture 5: Trees');
    expect(rows[0]).toHaveTextContent('+30 points');
    expect(rows[0]).toHaveTextContent('Waiting');
    expect(rows[1]).toHaveTextContent('−12 points');
    expect(rows[1]).toHaveTextContent('Taken back');

    const badges = screen.getByRole('region', { name: 'Badges' });
    expect(within(badges).getByText('Helper')).toBeVisible();
  });

  it('invites a first upload when there is nothing yet', async () => {
    render(
      <RewardsScreen
        source={
          new FakeSource([
            {
              ok: true,
              summary: {
                available: 0,
                pending: 0,
                week: { earned: 0, cap: 100 },
                history: [],
                badges: [],
              },
            },
          ])
        }
      />,
    );
    expect(
      await screen.findByRole('link', { name: 'Upload notes or a past paper' }),
    ).toHaveAttribute('href', '/upload');
    expect(screen.getByText(/earns the Helper badge/)).toBeVisible();
    expect(screen.getByText('points ready')).toBeVisible();
  });

  it('asks a signed-out visitor to log in and come back', async () => {
    render(<RewardsScreen source={new FakeSource([{ ok: false, problem: 'signed_out' }])} />);
    const link = await screen.findByRole('link', { name: 'Log in' });
    expect(link.getAttribute('href')).toContain('/login');
    expect(link.getAttribute('href')).toContain(encodeURIComponent('/rewards'));
  });

  it('offers a retry when the API is out of reach', async () => {
    const source = new FakeSource([{ ok: false, problem: 'network' }, full]);
    render(<RewardsScreen source={source} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach Campus Hand');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('points ready')).toBeVisible();
    expect(source.calls).toBe(2);
  });
});
