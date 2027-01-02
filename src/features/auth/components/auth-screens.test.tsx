import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import { ThemePill } from '@/features/theme/theme-pill';
import { ApiAuthClient } from '../models/api-auth-client';
import type { AuthClient } from '../models/auth-client';
import { TurnstileBotCheck, type TurnstileApi } from '../models/bot-check';
import { AuthFlowStore, type AuthFlowState } from '../models/auth-flow-store';
import { PreviewAuthClient } from '../models/preview-auth-client';
import { AuthLayout } from './auth-layout';
import { AuthProvider } from './auth-hooks';
import { ForgotPasswordScreen } from './forgot-password-screen';
import { LogInScreen } from './log-in-screen';
import { OtherDeviceScreen } from './other-device-screen';
import { ResetPasswordScreen } from './reset-password-screen';
import { SignUpScreen } from './sign-up-screen';
import { VerifyEmailScreen } from './verify-email-screen';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

class MemoryStorage implements PreferenceStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

function renderScreen(
  ui: ReactElement,
  { flow, client = new PreviewAuthClient(0) }: { flow?: AuthFlowState; client?: AuthClient } = {},
) {
  const store = new AuthFlowStore(new MemoryStorage());
  if (flow) store.start(flow);
  const user = userEvent.setup();
  render(
    <AuthProvider client={client} flowStore={store}>
      {ui}
    </AuthProvider>,
  );
  return { user, store };
}

const field = (name: RegExp | string) => screen.getByLabelText(name, { selector: 'input' });

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('Sign up', () => {
  it('explains every problem and moves focus to the first one', async () => {
    const { user } = renderScreen(<SignUpScreen />);
    await user.type(field('Password'), 'short');
    await user.type(field(/Phone/), '123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Enter your full name.')).toBeInTheDocument();
    expect(screen.getByText(/Enter an email like/)).toBeInTheDocument();
    expect(screen.getByText(/Too short/)).toBeInTheDocument();
    expect(screen.getByText(/a mobile number like 772 123 456/)).toBeInTheDocument();
    expect(field('Full name')).toHaveFocus();
    expect(field('Full name')).toHaveAttribute('aria-invalid', 'true');

    await user.type(field('Full name'), 'N');
    expect(screen.queryByText('Enter your full name.')).not.toBeInTheDocument();
  });

  it('creates the account and goes to step 2 with the details handed over', async () => {
    window.history.replaceState(null, '', '/signup?returnTo=%2Fnotes%2Fcsc-1100');
    const { user, store } = renderScreen(<SignUpScreen />);
    await user.type(field('Full name'), 'Nakato Sarah');
    await user.type(field('Email'), 'nakato.sarah@gmail.com');
    await user.type(field('Password'), 'mango tea at 4pm');
    expect(screen.getByText('Strong. Nice one.')).toBeInTheDocument();
    await user.type(field(/Phone/), '0772 123 456');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(router.push).toHaveBeenCalledWith('/signup/verify?returnTo=%2Fnotes%2Fcsc-1100');
    expect(store.getSnapshot()).toMatchObject({
      name: 'Nakato Sarah',
      email: 'nakato.sarah@gmail.com',
      phone: '+256772123456',
      channel: 'email',
    });
    expect(JSON.stringify(store.getSnapshot())).not.toContain('mango');
  });

  it('never says an email is taken: a registered email goes on to "Check your email" too', async () => {
    const { user } = renderScreen(<SignUpScreen />);
    await user.type(field('Full name'), 'Nakato Sarah');
    await user.type(field('Email'), 'taken@gmail.com');
    await user.type(field('Password'), 'mango tea at 4pm');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/signup/verify'));
    expect(screen.queryByText(/already uses this email/)).not.toBeInTheDocument();
  });

  it('puts a phone number the API refuses on the phone field', async () => {
    const client = new PreviewAuthClient(0);
    vi.spyOn(client, 'signUp').mockResolvedValue({ ok: false, error: 'invalid_phone' });
    const { user } = renderScreen(<SignUpScreen />, { client });
    await user.type(field('Full name'), 'Nakato Sarah');
    await user.type(field('Email'), 'nakato@gmail.com');
    await user.type(field('Password'), 'mango tea at 4pm');
    await user.type(field(/Phone/), '772 123 456');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText(/Enter a Ugandan mobile number/)).toBeInTheDocument();
    expect(field(/Phone/)).toHaveFocus();
  });

  it('refills the form when coming back to change the email', () => {
    renderScreen(<SignUpScreen />, {
      flow: { name: 'Nakato Sarah', email: 'old@gmail.com', phone: '+256772123456' },
    });
    expect(field('Full name')).toHaveValue('Nakato Sarah');
    expect(field('Email')).toHaveValue('old@gmail.com');
    expect(field(/Phone/)).toHaveValue('772 123 456');
    expect(field('Password')).toHaveValue('');
  });

  it('shows the preview tips only with the preview client', () => {
    renderScreen(<SignUpScreen />);
    expect(screen.getByText('Preview mode: nothing is saved')).toBeInTheDocument();
  });

  it('shows Google errors next to the Google button', async () => {
    const { user } = renderScreen(<SignUpScreen />);
    await user.click(screen.getByRole('button', { name: 'Sign up with Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/isn't switched on yet/);
  });
});

describe('Check your email', () => {
  // A fresh "code sent" time for every test, so the resend countdown does not
  // depend on how long the earlier tests took.
  const flow = (): AuthFlowState => ({
    name: 'Nakato Sarah',
    email: 'nakato.sarah@gmail.com',
    phone: '+256772123456',
    channel: 'email',
    codeSentAt: Date.now(),
  });

  it('asks to start again when opened without signing up first', () => {
    renderScreen(<VerifyEmailScreen />);
    expect(screen.getByRole('heading', { name: 'Start again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/signup');
  });

  it('shows where the code went, the resend timer and the SMS option', () => {
    renderScreen(<VerifyEmailScreen />, { flow: flow() });
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText('nakato.sarah@gmail.com')).toBeInTheDocument();
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();
    // Just sent: a full minute shows as "1:00", a moment later "0:59" and so on.
    expect(screen.getByText(/Resend in (1:00|0:5\d)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change it' })).toHaveAttribute(
      'href',
      '/signup#email',
    );
  });

  it('tells everyone the same thing, account or not', () => {
    renderScreen(<VerifyEmailScreen />, { flow: flow() });
    expect(
      screen.getByText(/If this email already has a Campus Hand account, we emailed it a link/),
    ).toBeInTheDocument();
  });

  it('says what is wrong with a bad code', async () => {
    const { user } = renderScreen(<VerifyEmailScreen />, { flow: flow() });
    await user.click(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(screen.getByText('Enter all 6 digits of the code.')).toBeInTheDocument();

    await user.type(field('Code'), '000000');
    await user.click(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(await screen.findByText(/That code is incorrect or has expired/)).toBeInTheDocument();
    expect(field('Code')).toHaveFocus();
  });

  it('confirms the code, then picks a place on the way to where the student started', async () => {
    window.history.replaceState(null, '', '/signup/verify?returnTo=%2Fnotes%2Fcsc-1100');
    const { user, store } = renderScreen(<VerifyEmailScreen />, { flow: flow() });
    await user.type(field('Code'), '123 456');
    await user.click(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(router.replace).toHaveBeenCalledWith('/place?from=signup&returnTo=%2Fnotes%2Fcsc-1100');
    expect(store.getSnapshot()).toBeNull();
  });

  it('switches to SMS and back', async () => {
    const { user, store } = renderScreen(<VerifyEmailScreen />, { flow: flow() });
    await user.click(screen.getByRole('button', { name: 'Send by SMS instead' }));
    expect(await screen.findByRole('heading', { name: 'Check your phone' })).toBeInTheDocument();
    expect(screen.getByText('+256 772 123 456')).toBeInTheDocument();
    // Same words whether or not a text went out, with other ways in.
    expect(screen.getByRole('status')).toHaveTextContent(
      'If we can text this number, a code is on its way.',
    );
    expect(screen.queryByText('New code sent.')).not.toBeInTheDocument();
    const help = screen.getByText(/No text after a minute\?/);
    expect(help).toHaveTextContent(
      'No text after a minute? Check your email too, we may have sent you a message there. You can also get the code by email, or log in if you already have an account. Wrong number? Change it.',
    );
    expect(screen.getByRole('link', { name: 'log in' })).toHaveAttribute('href', '/login');
    expect(store.getSnapshot()?.channel).toBe('sms');
    expect(screen.getByRole('link', { name: 'Change it' })).toHaveAttribute(
      'href',
      '/signup#phone',
    );

    await user.click(screen.getByRole('button', { name: 'Send by email instead' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('New code sent.');
    expect(screen.queryByText(/No text after a minute/)).not.toBeInTheDocument();
  });

  it('offers Resend once the wait is over, and hides SMS without a phone', async () => {
    const { user } = renderScreen(<VerifyEmailScreen />, {
      flow: { email: 'a@gmail.com', codeSentAt: 0 },
    });
    expect(screen.queryByRole('button', { name: 'Send by SMS instead' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resend code' }));
    expect(await screen.findByText('New code sent.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend code' })).not.toBeInTheDocument();
  });

  it('explains why when sent here from log-in with an unconfirmed email', () => {
    renderScreen(<VerifyEmailScreen />, {
      flow: { email: 'a@gmail.com', reason: 'unverified', codeSentAt: Date.now() },
    });
    expect(screen.getByText(/Confirm your email to finish/)).toBeInTheDocument();
    expect(screen.queryByText('Step 2 of 2')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/login');
  });

  describe('confirming the email from the app (signed in already)', () => {
    const confirmFlow = (): AuthFlowState => ({
      email: 'nakato.sarah@gmail.com',
      channel: 'email',
      reason: 'confirm',
    });

    it('sends nothing until asked, then asks for the code', async () => {
      window.history.replaceState(null, '', '/signup/verify?returnTo=%2Fblog');
      const client = new PreviewAuthClient(0);
      const send = vi.spyOn(client, 'sendVerificationCode');
      const { user, store } = renderScreen(<VerifyEmailScreen />, {
        flow: confirmFlow(),
        client,
      });

      expect(screen.getByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument();
      expect(screen.getByText('nakato.sarah@gmail.com')).toBeInTheDocument();
      expect(screen.queryByText('Step 2 of 2')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/blog');
      // A typo can be fixed before any code is sent.
      expect(screen.getByRole('link', { name: 'Change it' })).toHaveAttribute(
        'href',
        '/change-email?returnTo=%2Fblog',
      );
      expect(send).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Email me a code' }));
      expect(send).toHaveBeenCalledWith({
        channel: 'email',
        email: 'nakato.sarah@gmail.com',
        phone: undefined,
      });
      expect(await screen.findByLabelText('Code', { selector: 'input' })).toBeInTheDocument();
      expect(store.getSnapshot()?.codeSentAt).toEqual(expect.any(Number));
      // First send: no "New code sent." and no sign-up wording.
      expect(screen.queryByText('New code sent.')).not.toBeInTheDocument();
      expect(screen.queryByText(/emailed it a link/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /SMS instead/ })).not.toBeInTheDocument();
      expect(screen.getByText(/Check Spam and Promotions. Wrong email\?/)).toBeInTheDocument();
      // Fixing a typo swaps the account's email; it never starts a new sign-up.
      expect(screen.getByRole('link', { name: 'Change it' })).toHaveAttribute(
        'href',
        '/change-email?returnTo=%2Fblog',
      );
    });

    it('goes back to the page it came from once the code is right', async () => {
      window.history.replaceState(null, '', '/signup/verify?returnTo=%2Fcourse-units');
      const { user, store } = renderScreen(<VerifyEmailScreen />, {
        flow: { ...confirmFlow(), codeSentAt: Date.now() },
      });
      expect(screen.getByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument();
      await user.type(field('Code'), '123456');
      await user.click(screen.getByRole('button', { name: 'Confirm and continue' }));
      expect(router.replace).toHaveBeenCalledWith('/course-units');
      expect(store.getSnapshot()).toBeNull();
    });

    it('shows why the code could not be sent', async () => {
      const client = new PreviewAuthClient(0);
      vi.spyOn(client, 'sendVerificationCode').mockResolvedValue({
        ok: false,
        error: 'network',
      });
      const { user } = renderScreen(<VerifyEmailScreen />, { flow: confirmFlow(), client });
      await user.click(screen.getByRole('button', { name: 'Email me a code' }));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Email me a code' })).toBeInTheDocument();
    });
  });
});

describe('Coming back to a screen Next kept alive', () => {
  it('is not stuck on "Checking the code…" after it succeeded earlier', async () => {
    const client = new PreviewAuthClient(0);
    const store = new AuthFlowStore(new MemoryStorage());
    store.start({ email: 'a@gmail.com', channel: 'email', codeSentAt: Date.now() });
    const user = userEvent.setup();
    const ui = (mode: 'visible' | 'hidden') => (
      <AuthProvider client={client} flowStore={store}>
        <Activity mode={mode}>
          <VerifyEmailScreen />
        </Activity>
      </AuthProvider>
    );
    const view = render(ui('visible'));
    await user.type(field('Code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirm and continue' }));
    // Success: the flow is cleared and the screen navigates (its button stays busy meanwhile).
    expect(router.replace).toHaveBeenCalled();
    expect(store.getSnapshot()).toBeNull();

    // Navigated away (hidden), then back with a new flow from the app's nudge.
    view.rerender(ui('hidden'));
    act(() =>
      store.start({
        email: 'a@gmail.com',
        channel: 'email',
        reason: 'confirm',
        codeSentAt: Date.now(),
      }),
    );
    view.rerender(ui('visible'));
    expect(await screen.findByRole('button', { name: 'Confirm and continue' })).toBeEnabled();
  });
});

describe('Log in', () => {
  async function logIn(identifier: string, password = 'mango tea at 4pm') {
    const rendered = renderScreen(<LogInScreen />);
    await rendered.user.type(field('Email or phone'), identifier);
    await rendered.user.type(field('Password'), password);
    await rendered.user.click(screen.getByRole('button', { name: 'Log in' }));
    return rendered;
  }

  it('checks the fields before sending anything', async () => {
    const { user } = renderScreen(<LogInScreen />);
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText(/Enter your email, or a mobile number/)).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Keep me logged in' })).toBeChecked();
  });

  it('signs in and returns to the page that asked', async () => {
    window.history.replaceState(null, '', '/login?returnTo=%2Fpast-papers');
    await logIn('nakato@gmail.com');
    expect(router.replace).toHaveBeenCalledWith('/past-papers');
  });

  it('shows a wrong-password message with a reset link', async () => {
    await logIn('nakato@gmail.com', 'wrong-pass');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/don't match/);
    expect(within(alert).getByRole('link', { name: 'Reset your password' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('sends an unconfirmed account to confirm its email', async () => {
    const { store } = await logIn('unverified@gmail.com');
    expect(router.push).toHaveBeenCalledWith('/signup/verify');
    expect(store.getSnapshot()).toMatchObject({
      email: 'unverified@gmail.com',
      reason: 'unverified',
    });
  });

  it("explains Google's ?error= in general words", () => {
    window.history.replaceState(null, '', '/login?error=account_not_linked');
    renderScreen(<LogInScreen />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Log in the way you did before/);
  });

  it('shows one general message for any other Google error', () => {
    window.history.replaceState(null, '', '/login?error=state_mismatch');
    renderScreen(<LogInScreen />);
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn't sign you in with Google/);
  });

  it('goes to the other-device screen when another device is signed in', async () => {
    const { store } = await logIn('0772 123 000');
    expect(router.push).toHaveBeenCalledWith('/login/other-device');
    expect(store.getSnapshot()?.device?.name).toBe('Tecno Spark 20, Chrome');
  });

  it('carries the typed email to "Forgot password?"', async () => {
    const { user, store } = renderScreen(<LogInScreen />);
    await user.type(field('Email or phone'), 'nakato@gmail.com');
    await user.click(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(store.getSnapshot()?.identifier).toEqual({ kind: 'email', value: 'nakato@gmail.com' });
  });

  it('lets the password be shown and hidden', async () => {
    const { user } = renderScreen(<LogInScreen />);
    expect(field('Password')).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(field('Password')).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('Signed in on another device', () => {
  const flow: AuthFlowState = {
    identifier: { kind: 'email', value: 'nakato@gmail.com' },
    takeoverChannel: 'email',
    maskedContact: 'n•••••@gmail.com',
    device: {
      name: 'Tecno Spark 20, Chrome',
      lastActiveAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      place: 'Kampala',
    },
  };

  it('sends people back to log in when opened directly', () => {
    renderScreen(<OtherDeviceScreen />);
    expect(screen.getByRole('link', { name: 'Back to log in' })).toHaveAttribute('href', '/login');
  });

  it('describes the other device and where the code went', () => {
    renderScreen(<OtherDeviceScreen />, { flow });
    expect(screen.getByText('Tecno Spark 20, Chrome')).toBeInTheDocument();
    expect(screen.getByText('Last active 2 hours ago, Kampala')).toBeInTheDocument();
    expect(screen.getByText('n•••••@gmail.com')).toBeInTheDocument();
  });

  it('says the code was texted when the account has only a confirmed phone', () => {
    renderScreen(<OtherDeviceScreen />, {
      flow: { ...flow, takeoverChannel: 'sms', maskedContact: '+256 7•• ••• 456' },
    });
    expect(screen.getByText(/enter the code we texted to/)).toBeInTheDocument();
    expect(screen.getByText('+256 7•• ••• 456')).toBeInTheDocument();
  });

  it('signs the other device out with the right code', async () => {
    const { user, store } = renderScreen(<OtherDeviceScreen />, { flow });
    await user.type(field('Code'), '111111');
    await user.click(
      screen.getByRole('button', { name: 'Sign out the other device and continue' }),
    );
    expect(await screen.findByText(/That code is incorrect or has expired/)).toBeInTheDocument();

    await user.clear(field('Code'));
    await user.type(field('Code'), '123456');
    await user.click(
      screen.getByRole('button', { name: 'Sign out the other device and continue' }),
    );
    expect(router.replace).toHaveBeenCalledWith('/home');
    expect(store.getSnapshot()).toBeNull();
  });

  it('can be cancelled', async () => {
    const { user, store } = renderScreen(<OtherDeviceScreen />, { flow });
    await user.click(screen.getByRole('button', { name: 'Cancel, stay signed out here' }));
    expect(router.replace).toHaveBeenCalledWith('/login');
    expect(store.getSnapshot()).toBeNull();
  });
});

describe('Forgot and reset password', () => {
  it('prefills what was typed on log-in and sends the code', async () => {
    const { user, store } = renderScreen(<ForgotPasswordScreen />, {
      flow: { identifier: { kind: 'phone', value: '+256772123456' } },
    });
    expect(field('Email or phone')).toHaveValue('+256 772 123 456');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));
    expect(router.push).toHaveBeenCalledWith('/forgot-password/reset');
    expect(store.getSnapshot()?.codeSentAt).toBeTypeOf('number');
  });

  it('checks the email or phone first', async () => {
    const { user } = renderScreen(<ForgotPasswordScreen />);
    await user.type(field('Email or phone'), 'nakato');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));
    expect(screen.getByText(/Enter your email, or a mobile number/)).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('asks for a reset code first when opened directly', () => {
    renderScreen(<ResetPasswordScreen />);
    expect(screen.getByRole('link', { name: 'Get a reset code' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('sets a new password with the code, showing strength as it is typed', async () => {
    const { user, store } = renderScreen(<ResetPasswordScreen />, {
      flow: { identifier: { kind: 'email', value: 'nakato@gmail.com' }, codeSentAt: Date.now() },
    });
    expect(screen.getByText('n•••••@gmail.com')).toBeInTheDocument();
    await user.type(field('New password'), 'nakato123');
    await user.click(screen.getByRole('button', { name: 'Save and log in' }));
    expect(screen.getByText('Enter all 6 digits of the code.')).toBeInTheDocument();
    expect(screen.getByText(/Avoid your name or email/)).toBeInTheDocument();

    await user.type(field('Code'), '123456');
    await user.clear(field('New password'));
    await user.type(field('New password'), 'Kampala-rain7');
    expect(screen.getByText(/Good. Long phrases like/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save and log in' }));
    expect(router.replace).toHaveBeenCalledWith('/home');
    expect(store.getSnapshot()).toBeNull();
  });

  it('says when the reset code is wrong, and says "by SMS" for phones', async () => {
    const { user } = renderScreen(<ResetPasswordScreen />, {
      flow: { identifier: { kind: 'phone', value: '+256772123456' }, codeSentAt: 0 },
    });
    expect(screen.getByText(/by SMS/)).toBeInTheDocument();
    await user.type(field('Code'), '999999');
    await user.type(field('New password'), 'mango tea at 4pm');
    await user.click(screen.getByRole('button', { name: 'Save and log in' }));
    expect(await screen.findByText(/Wait 10 minutes/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resend code' }));
    expect(await screen.findByText('New code sent.')).toBeInTheDocument();
  });
});

describe('request states', () => {
  it('shows the busy label while waiting and blocks a second tap', async () => {
    let finish: () => void = () => {};
    const slow = new PreviewAuthClient(0);
    vi.spyOn(slow, 'requestPasswordReset').mockImplementation(
      () => new Promise((resolve) => (finish = () => resolve({ ok: true, value: undefined }))),
    );
    const { user } = renderScreen(<ForgotPasswordScreen />, { client: slow });
    await user.type(field('Email or phone'), 'nakato@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));
    const busy = screen.getByRole('button', { name: /Sending the code/ });
    expect(busy).toBeDisabled();
    await act(async () => finish());
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('shows a connection message when the request fails outright', async () => {
    const broken = new PreviewAuthClient(0);
    vi.spyOn(broken, 'requestPasswordReset').mockRejectedValue(new Error('boom'));
    const { user } = renderScreen(<ForgotPasswordScreen />, { client: broken });
    await user.type(field('Email or phone'), 'nakato@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Something went wrong/);
  });
});

describe('bot check (Turnstile)', () => {
  /** Cloudflare's script, answering only when the test says so. */
  function slowTurnstile() {
    let options: Parameters<TurnstileApi['render']>[1] | undefined;
    const api: TurnstileApi = {
      render: (_slot, o) => {
        options = o;
        return 'widget-1';
      },
      execute: vi.fn(),
      reset: vi.fn(),
    };
    return { api, answer: (token: string) => options?.callback(token) };
  }

  it('says "Checking…" and sends nothing until Turnstile has given a token', async () => {
    const turnstile = slowTurnstile();
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async () => new Response('{}', { status: 200 }),
    );
    const client = new ApiAuthClient(
      'http://api.test',
      'https://x',
      fetcher,
      new TurnstileBotCheck('site-key', () => Promise.resolve(turnstile.api)),
    );
    const { user } = renderScreen(<SignUpScreen />, { client });
    await user.type(field('Full name'), 'Nakato Sarah');
    await user.type(field('Email'), 'nakato.sarah@gmail.com');
    await user.type(field('Password'), 'mango tea at 4pm');

    const waiting = screen.getByRole('button', { name: 'Checking…' });
    expect(waiting).toBeDisabled();
    await user.click(waiting);
    expect(fetcher).not.toHaveBeenCalled();

    await act(async () => turnstile.answer('token-1'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/signup/verify'));
    expect(fetcher).toHaveBeenCalledTimes(1);
    const init = fetcher.mock.calls[0]?.[1];
    expect(init?.headers).toMatchObject({ 'x-captcha-response': 'token-1' });
  });
});

describe('AuthLayout and the Day/Night button', () => {
  it('shows the brand panel and switches theme', async () => {
    const user = userEvent.setup();
    render(
      <AuthLayout>
        <p>form</p>
      </AuthLayout>,
    );
    const panel = screen.getByRole('complementary', { name: 'About Campus Hand' });
    expect(panel).toHaveTextContent('Tutors and classmates from your own campus');
    expect(panel).not.toHaveTextContent(/Kampala|Ugand/);
    const pill = screen.getByRole('button', { name: 'Switch to Night mode' });
    await user.click(pill);
    expect(document.documentElement.dataset.theme).toBe('night');
    expect(screen.getByRole('button', { name: 'Switch to Day mode' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Switch to Day mode' }));
    expect(document.documentElement.dataset.theme).toBe('day');
  });

  it('renders the pill on its own', () => {
    render(<ThemePill className="x" />);
    expect(screen.getByRole('button')).toHaveClass('theme-pill', 'x');
  });
});
