import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import { Account, type AccountSource } from '../models/account';
import { AuthFlowStore } from '../models/auth-flow-store';
import { EmailNudgeSnooze } from '../models/email-nudge-snooze';
import { AuthProvider } from './auth-hooks';
import { ConfirmEmailNudge } from './confirm-email-nudge';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

class MemoryStorage implements PreferenceStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

const unconfirmed = new Account('id-1', 'Nakato Sarah', 'nakato@gmail.com', false, '+256772123456');

function renderNudge(
  account: Account | null,
  snooze = new EmailNudgeSnooze(new MemoryStorage()),
  variant: 'panel' | 'slim' = 'panel',
) {
  const source: AccountSource = { current: () => Promise.resolve(account) };
  const store = new AuthFlowStore(new MemoryStorage());
  const user = userEvent.setup();
  const view = render(
    <AuthProvider accountSource={source} flowStore={store}>
      <ConfirmEmailNudge snooze={snooze} variant={variant} />
    </AuthProvider>,
  );
  return { user, store, snooze, view };
}

beforeEach(() => router.push.mockReset());
afterEach(() => window.history.replaceState(null, '', '/'));

describe('ConfirmEmailNudge', () => {
  it('asks a person signed in by SMS to confirm their email', async () => {
    renderNudge(unconfirmed);
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Confirm your email' })).toHaveTextContent(
      'So you can log in with nakato@gmail.com and reset your password if you forget it.',
    );
  });

  it('"Change it" opens the change-email screen and comes back to this page', async () => {
    window.history.replaceState(null, '', '/blog?topic=fees');
    const { user } = renderNudge(unconfirmed);
    expect(await screen.findByText('Wrong email?')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Change it' }));
    expect(router.push).toHaveBeenCalledWith('/change-email?returnTo=%2Fblog%3Ftopic%3Dfees');
  });

  it('is one slim line on full-screen pages like the reader', async () => {
    window.history.replaceState(null, '', '/read/pp1');
    const { user, store } = renderNudge(unconfirmed, undefined, 'slim');
    const banner = await screen.findByRole('region', { name: 'Confirm your email' });
    expect(banner).toHaveTextContent('nakato@gmail.com');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect(store.getSnapshot()?.reason).toBe('confirm');
    expect(router.push).toHaveBeenCalledWith('/signup/verify?returnTo=%2Fread%2Fpp1');
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('shows nothing when signed out or already confirmed', async () => {
    const signedOut = renderNudge(null);
    await act(async () => {});
    expect(signedOut.view.container).toBeEmptyDOMElement();
    signedOut.view.unmount();

    const confirmed = renderNudge(new Account('id', 'A', 'a@gmail.com', true));
    await act(async () => {});
    expect(confirmed.view.container).toBeEmptyDOMElement();
  });

  it('opens the code screen and comes back to this page', async () => {
    window.history.replaceState(null, '', '/course-units?year=2');
    const { user, store } = renderNudge(unconfirmed);
    await user.click(await screen.findByRole('button', { name: 'Confirm email' }));
    expect(store.getSnapshot()).toEqual({
      email: 'nakato@gmail.com',
      channel: 'email',
      reason: 'confirm',
    });
    expect(router.push).toHaveBeenCalledWith('/signup/verify?returnTo=%2Fcourse-units%3Fyear%3D2');
  });

  it('"Not now" hides it for the rest of the visit', async () => {
    const { user, snooze } = renderNudge(unconfirmed);
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(snooze.isSnoozed('nakato@gmail.com')).toBe(true);
  });

  it('stays hidden after "Not now" on the next page', async () => {
    const snooze = new EmailNudgeSnooze(new MemoryStorage());
    snooze.snooze('nakato@gmail.com');
    const { view } = renderNudge(unconfirmed, snooze);
    await act(async () => {});
    expect(view.container).toBeEmptyDOMElement();
  });
});
