import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '@/features/auth/components/auth-hooks';
import { Account, type AccountSource } from '@/features/auth/models/account';
import {
  type AutoRenewLookup,
  type AutoRenewSource,
  type AutoRenewStop,
  RenewingPlan,
} from '../models/auto-renew';
import { ProSettings } from './pro-settings';

const NOW = Date.parse('2026-12-09T09:00:00Z');
const monthly = new RenewingPlan('s1', 'pro-month', 'Pro, 1 month', new Date('2026-12-01'));
const pro = new Account('a', 'N', 'n@x.ug', true, null, new Date('2026-12-31T09:00:00Z'));

class FakeRenewals implements AutoRenewSource {
  stops = 0;
  constructor(
    readonly mode: 'api' | 'preview' = 'api',
    private readonly lookups: AutoRenewLookup[] = [{ ok: true, renewing: [monthly] }],
    private readonly stopWith: AutoRenewStop = { ok: true, stopped: 1 },
  ) {}
  async renewing(): Promise<AutoRenewLookup> {
    return this.lookups.length > 1 ? this.lookups.shift()! : this.lookups[0];
  }
  async stop(): Promise<AutoRenewStop> {
    this.stops += 1;
    return this.stopWith;
  }
}

function renderSettings(source: AutoRenewSource, account: Account | null = pro) {
  const accounts: AccountSource = { current: () => Promise.resolve(account) };
  return render(
    <AuthProvider accountSource={accounts}>
      <ProSettings nowMs={NOW} source={source} />
    </AuthProvider>,
  );
}

describe('ProSettings', () => {
  it('names a plan once when two older series renew it', async () => {
    const again = new RenewingPlan('s2', 'pro-month', 'Pro, 1 month', new Date('2026-12-05'));
    renderSettings(new FakeRenewals('api', [{ ok: true, renewing: [monthly, again] }]));
    expect(
      await screen.findByText('Your card renews Pro, 1 month by itself.', { exact: false }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Pro, 1 month and Pro, 1 month/)).not.toBeInTheDocument();
  });

  it('shows when Pro ends and turns card renewal off after asking', async () => {
    const user = userEvent.setup();
    const source = new FakeRenewals();
    renderSettings(source);
    expect(screen.getByText('Loading your Pro…')).toBeInTheDocument();
    expect(await screen.findByText('You have Pro until 31 Dec.')).toBeInTheDocument();
    expect(screen.getByText(/Your card renews Pro, 1 month by itself/)).toBeInTheDocument();
    expect(screen.queryByText(/Preview: payments are not live/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Turn off automatic renewal' }));
    expect(screen.getByRole('heading', { name: 'Turn off automatic renewal?' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Keep it on' }));
    expect(source.stops).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Turn off automatic renewal' }));
    expect(screen.getByText(/The Pro you’ve paid for stays until 31 Dec\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Turn it off' }));
    expect(await screen.findByRole('heading', { name: 'Automatic renewal is off' })).toHaveFocus();
    expect(screen.getByText(/We’ve emailed you to confirm/)).toBeInTheDocument();
    expect(source.stops).toBe(1);
  });

  it('says when turning it off fails, and lets the student try again', async () => {
    const user = userEvent.setup();
    const source = new FakeRenewals('api', undefined, { ok: false, error: 'network' });
    renderSettings(source);
    await user.click(await screen.findByRole('button', { name: 'Turn off automatic renewal' }));
    await user.click(screen.getByRole('button', { name: 'Turn it off' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That didn’t go through');
    expect(screen.getByRole('button', { name: 'Turn it off' })).toBeEnabled();
  });

  it('offers Pro to someone on Free with nothing renewing (preview)', async () => {
    renderSettings(new FakeRenewals('preview', [{ ok: true, renewing: [] }]), null);
    expect(await screen.findByText(/You’re on Free/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get Pro' })).toHaveAttribute('href', '/pro');
    expect(screen.getByText(/No card renews your Pro/)).toBeInTheDocument();
    expect(screen.getByText(/Preview: payments are not live/)).toBeInTheDocument();
  });

  it('asks to log in, or to try loading again', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSettings(
      new FakeRenewals('api', [{ ok: false, error: 'signed_out' }]),
      null,
    );
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent('/settings#pro')}`,
    );
    unmount();
    renderSettings(
      new FakeRenewals('api', [
        { ok: false, error: 'network' },
        { ok: true, renewing: [] },
      ]),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t load your Pro');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/No card renews your Pro/)).toBeInTheDocument();
  });
});
