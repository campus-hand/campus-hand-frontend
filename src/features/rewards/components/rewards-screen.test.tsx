import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { RewardsResult, RewardsSource, SpendOption, SpendResult } from '../models/rewards';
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
  spent: SpendOption[] = [];
  spendAnswer: SpendResult = { ok: false, problem: 'network' };
  spend(option: SpendOption): Promise<SpendResult> {
    this.spent.push(option);
    return Promise.resolve(this.spendAnswer);
  }
}

const d = (iso: string) => new Date(iso);

const full: RewardsResult = {
  ok: true,
  summary: {
    available: 40,
    pending: 30,
    week: { earned: 100, cap: 100 },
    offers: [
      { option: 'day', days: 1, points: 10 },
      { option: 'week', days: 7, points: 60 },
    ],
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
        proDays: null,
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
        proDays: null,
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
                offers: [],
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

  it('spends points on Pro after asking, then shows the new Pro end', async () => {
    const source = new FakeSource([full]);
    source.spendAnswer = {
      ok: true,
      points: 10,
      days: 1,
      proUntil: d('2026-12-21T09:00:00Z'),
      available: 30,
    };
    render(<RewardsScreen source={source} />);
    const spend = await screen.findByRole('region', { name: 'Spend on Pro' });
    expect(
      within(spend).getByRole('button', { name: 'Spend 60 points on 1 week of Pro' }),
    ).toBeDisabled();
    expect(within(spend).getByText('60 points, 20 more needed')).toBeVisible();

    await userEvent.click(
      within(spend).getByRole('button', { name: 'Spend 10 points on 1 day of Pro' }),
    );
    expect(within(spend).getByText('Spend 10 points on 1 day of Pro?')).toBeVisible();
    await userEvent.click(within(spend).getByRole('button', { name: 'Cancel' }));
    expect(source.spent).toEqual([]);

    await userEvent.click(
      within(spend).getByRole('button', { name: 'Spend 10 points on 1 day of Pro' }),
    );
    await userEvent.click(within(spend).getByRole('button', { name: 'Yes, spend them' }));
    expect(await within(spend).findByRole('status')).toHaveTextContent(
      'Done: 1 day of Pro added. Pro until 21 Dec 2026.',
    );
    expect(source.spent).toEqual(['day']);
    expect(source.calls).toBe(2); // the summary is read again
  });

  it('says why a spend did not go through', async () => {
    const source = new FakeSource([full]);
    source.spendAnswer = { ok: false, problem: 'not_enough' };
    render(<RewardsScreen source={source} />);
    const spend = await screen.findByRole('region', { name: 'Spend on Pro' });
    await userEvent.click(
      within(spend).getByRole('button', { name: 'Spend 10 points on 1 day of Pro' }),
    );
    await userEvent.click(within(spend).getByRole('button', { name: 'Yes, spend them' }));
    expect(await within(spend).findByRole('status')).toHaveTextContent(
      'You do not have enough points ready for that yet.',
    );
  });

  it('hides spending when nothing is offered', async () => {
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
                offers: [],
                history: [],
                badges: [],
              },
            },
          ])
        }
      />,
    );
    await screen.findByText('points ready');
    expect(screen.queryByRole('region', { name: 'Spend on Pro' })).toBeNull();
  });
});
