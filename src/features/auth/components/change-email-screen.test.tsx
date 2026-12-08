import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import { Account, type AccountSource } from '../models/account';
import type { AuthClient } from '../models/auth-client';
import { AuthFlowStore } from '../models/auth-flow-store';
import { EmailChange } from '../models/email-change';
import { PreviewAuthClient } from '../models/preview-auth-client';
import { AuthProvider } from './auth-hooks';
import { ChangeEmailScreen } from './change-email-screen';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

class MemoryStorage implements PreferenceStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

const typo = new Account('id-1', 'Nakato Sarah', 'nakato@gmal.com', false, '+256772123456');

function renderScreen(account: Account | null, client: AuthClient = new PreviewAuthClient(0)) {
  const source: AccountSource = { current: () => Promise.resolve(account) };
  const store = new AuthFlowStore(new MemoryStorage());
  const user = userEvent.setup();
  render(
    <AuthProvider client={client} flowStore={store} accountSource={source}>
      <ChangeEmailScreen />
    </AuthProvider>,
  );
  return { user, store };
}

const newEmail = () => screen.getByLabelText('New email', { selector: 'input' });

beforeEach(() => router.push.mockReset());
afterEach(() => window.history.replaceState(null, '', '/'));

describe('EmailChange', () => {
  it('wants a real address that is not the current one', () => {
    expect(EmailChange.check('a@gmal.com', ' A@Gmail.com ')).toEqual({
      ok: true,
      value: 'a@gmail.com',
    });
    expect(EmailChange.check('a@gmal.com', 'A@gmal.com')).toEqual({ ok: false, error: 'same' });
    expect(EmailChange.check('a@gmal.com', 'not an email')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

describe('Change your email', () => {
  it('shows the current address and swaps it, then goes to the code with the code already sent', async () => {
    window.history.replaceState(null, '', '/change-email?returnTo=%2Fcourse-units');
    const client = new PreviewAuthClient(0);
    const change = vi.spyOn(client, 'changeEmail');
    const { user, store } = renderScreen(typo, client);

    expect(await screen.findByRole('heading', { name: 'Change your email' })).toBeInTheDocument();
    expect(screen.getByText('nakato@gmal.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/course-units');

    await user.type(newEmail(), 'Nakato@Gmail.com');
    await user.click(screen.getByRole('button', { name: 'Save and send code' }));

    expect(change).toHaveBeenCalledWith({ newEmail: 'nakato@gmail.com' });
    expect(store.getSnapshot()).toEqual({
      email: 'nakato@gmail.com',
      channel: 'email',
      reason: 'confirm',
      codeSentAt: expect.any(Number),
    });
    expect(router.push).toHaveBeenCalledWith('/signup/verify?returnTo=%2Fcourse-units');
  });

  it('explains a bad or unchanged address and keeps focus on the field', async () => {
    const { user } = renderScreen(typo);
    await screen.findByRole('heading', { name: 'Change your email' });

    await user.click(screen.getByRole('button', { name: 'Save and send code' }));
    expect(screen.getByText('Enter an email like you@gmail.com.')).toBeInTheDocument();
    expect(newEmail()).toHaveFocus();

    await user.type(newEmail(), 'nakato@gmal.com');
    await user.click(screen.getByRole('button', { name: 'Save and send code' }));
    expect(screen.getByText(/That's the email you have now/)).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('shows what the API said when it refuses', async () => {
    const client = new PreviewAuthClient(0);
    vi.spyOn(client, 'changeEmail').mockResolvedValue({ ok: false, error: 'email_confirmed' });
    const { user } = renderScreen(typo, client);
    await user.type(
      await screen.findByLabelText('New email', { selector: 'input' }),
      'a@gmail.com',
    );
    await user.click(screen.getByRole('button', { name: 'Save and send code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/confirmed already/);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('asks to log in first when signed out', async () => {
    window.history.replaceState(null, '', '/change-email?returnTo=%2Fblog');
    renderScreen(null);
    expect(await screen.findByRole('heading', { name: 'Log in first' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fblog',
    );
  });

  it('says a confirmed email cannot be changed here', async () => {
    renderScreen(new Account('id', 'A', 'a@gmail.com', true));
    expect(
      await screen.findByRole('heading', { name: 'Your email is confirmed' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('New email')).not.toBeInTheDocument();
  });
});
