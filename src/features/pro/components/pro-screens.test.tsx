import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/components/auth-hooks';
import { Account, type AccountSource } from '@/features/auth/models/account';
import {
  type CheckoutRequest,
  type CheckoutSource,
  type CheckoutStart,
  type PaymentLookup,
  PaymentRecord,
} from '../models/checkout';
import {
  type AutoRenewLookup,
  type AutoRenewSource,
  type AutoRenewStop,
  RenewingPlan,
} from '../models/auto-renew';
import { PlanCatalog } from '../models/plan';
import { PreviewCheckoutSource } from '../models/preview-checkout-source';
import { PreviewPaymentSource } from '../models/preview-payment-source';
import { ChooseMethodScreen } from './choose-method-screen';
import { ConfirmingScreen } from './confirming-screen';
import { MobileMoneyPay } from './mobile-money-pay';
import { PayScreen } from './pay-screen';
import { ProScreen } from './pro-screen';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const NOW = Date.parse('2026-11-12T09:00:00Z');
const catalog = new PlanCatalog();
const instant = () => new PreviewPaymentSource(0);
const never = () => new PreviewPaymentSource(10 * 60 * 1000);

/** A checkout that records what was asked and answers as told. */
class FakeCheckout implements CheckoutSource {
  readonly requests: CheckoutRequest[] = [];
  readonly lookups: string[] = [];
  constructor(
    readonly mode: 'api' | 'preview' = 'api',
    private readonly startWith: CheckoutStart = { ok: true, redirectUrl: 'https://pay.example/x' },
    private readonly answers: PaymentLookup[] = [],
  ) {}
  async start(request: CheckoutRequest): Promise<CheckoutStart> {
    this.requests.push(request);
    return this.startWith;
  }
  async payment(id: string): Promise<PaymentLookup> {
    this.lookups.push(id);
    return this.answers.length > 1 ? this.answers.shift()! : this.answers[0];
  }
}

/** Card renewals as told: none, or one renewing series. */
class FakeRenewals implements AutoRenewSource {
  readonly mode = 'api' as const;
  constructor(private readonly renewingNow: RenewingPlan[] = []) {}
  async renewing(): Promise<AutoRenewLookup> {
    return { ok: true, renewing: this.renewingNow };
  }
  async stop(): Promise<AutoRenewStop> {
    return { ok: true, stopped: this.renewingNow.length };
  }
}

function withAccount(ui: ReactNode, account: Account | null = null) {
  const source: AccountSource = { current: () => Promise.resolve(account) };
  return render(<AuthProvider accountSource={source}>{ui}</AuthProvider>);
}

const record = (status: string, extra: Record<string, unknown> = {}): PaymentLookup => ({
  ok: true,
  payment: PaymentRecord.fromApi({
    id: 'pay-1',
    status,
    amountUgx: 1500,
    plan: { code: 'pro-month', name: 'Pro, 1 month' },
    proUntil: null,
    ...extra,
  })!,
});

afterEach(() => {
  router.push.mockReset();
  window.history.replaceState(null, '', '/');
});

describe('ProScreen', () => {
  it('says the free questions are used up and compares Free with Pro', () => {
    withAccount(
      <ProScreen
        planId="month"
        credits={{ left: 0, perRefill: 3 }}
        isPro={false}
        nowMs={NOW}
        checkout={new FakeCheckout()}
      />,
    );
    expect(screen.getByText('Your 3 free credits are used up')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Keep studying without the wait' }),
    ).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Free and Pro compared' });
    const offline = within(table).getByRole('row', { name: /Offline reading/ });
    expect(offline).toHaveTextContent('NoYes');
    expect(screen.getByRole('radio', { name: /1 month/ })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Choose how to pay' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=month',
    );
    expect(screen.getByText('Mobile Money, card or bank.')).toBeInTheDocument();
  });

  it('changes the plan and the panel, which offers no Chipper Cash', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout();
    const navigate = vi.fn();
    withAccount(
      <ProScreen
        planId="month"
        credits={{ left: 2, perRefill: 3 }}
        isPro={false}
        nowMs={NOW}
        checkout={checkout}
        navigate={navigate}
      />,
    );
    expect(screen.getByText('2 of 3 free credits left')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Whole semester/ }));
    expect(screen.getByRole('link', { name: 'Choose how to pay' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=semester',
    );
    const panel = screen.getByRole('complementary', { name: 'Pay with' });
    expect(within(panel).getByText('Pro, whole semester')).toBeInTheDocument();
    expect(within(panel).getByText('UGX 5,000')).toBeInTheDocument();
    expect(within(panel).queryByRole('radio', { name: /Chipper/ })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('radio', { name: /Bank transfer/ }));
    expect(within(panel).getByRole('heading', { name: 'Pay from your bank' })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Continue to Pesapal' }));
    expect(checkout.requests[0]).toMatchObject({ method: 'bank', plan: { id: 'semester' } });
    expect(navigate).toHaveBeenCalledWith('https://pay.example/x');
  });

  it('tells a Pro student they have it (preview viewer)', () => {
    withAccount(
      <ProScreen
        planId="week"
        credits={{ left: 3, perRefill: 3 }}
        isPro
        nowMs={NOW}
        checkout={new FakeCheckout()}
      />,
    );
    expect(screen.getByText('You have Pro')).toBeInTheDocument();
  });

  it('reads Pro and its end date from the signed-in account', async () => {
    const account = new Account('a', 'N', 'n@x.ug', true, null, new Date('2026-12-12T09:00:00Z'));
    withAccount(
      <ProScreen
        planId="week"
        credits={{ left: 3, perRefill: 3 }}
        isPro={false}
        nowMs={NOW}
        checkout={new FakeCheckout()}
      />,
      account,
    );
    expect(await screen.findByText('You have Pro until 12 Dec')).toBeInTheDocument();
    expect(screen.getByText('Buying again adds the days on after 12 Dec.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage Pro' })).toHaveAttribute(
      'href',
      '/settings#pro',
    );
  });
});

describe('ChooseMethodScreen', () => {
  it('links the ways to pay offered now for the chosen plan', () => {
    render(<ChooseMethodScreen plan={catalog.find('week')} />);
    expect(screen.getByText('UGX 500')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mobile Money/ })).toHaveAttribute(
      'href',
      '/pro/pay/mobile-money?plan=week',
    );
    expect(screen.getByRole('link', { name: /Bank transfer/ })).toHaveAttribute(
      'href',
      '/pro/pay/bank?plan=week',
    );
    expect(screen.queryByRole('link', { name: /Chipper/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Pro' })).toHaveAttribute(
      'href',
      '/pro?plan=week',
    );
    expect(screen.getByText(/never sees your card number or PIN/)).toBeInTheDocument();
  });
});

describe('Mobile Money on the partner page', () => {
  it('checks an optional number, then continues to Pesapal', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout();
    const navigate = vi.fn();
    withAccount(
      <PayScreen
        method="mobile-money"
        planId="month"
        nowMs={NOW}
        checkout={checkout}
        navigate={navigate}
      />,
    );
    expect(screen.queryByText(/Preview: payments are not live/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Mobile Money number'), '12345');
    await user.click(screen.getByRole('button', { name: 'Continue to Pesapal' }));
    expect(screen.getByText(/Enter a mobile number like 0772 123 456/)).toBeInTheDocument();
    expect(checkout.requests).toHaveLength(0);

    await user.clear(screen.getByLabelText('Mobile Money number'));
    await user.type(screen.getByLabelText('Mobile Money number'), '0752 123 456');
    await user.click(screen.getByRole('button', { name: 'Continue to Pesapal' }));
    expect(checkout.requests[0].phone?.international).toBe('+256752123456');
    expect(checkout.requests[0].plan.id).toBe('month');
    expect(navigate).toHaveBeenCalledWith('https://pay.example/x');
    expect(screen.getByRole('button', { name: 'Opening Pesapal…' })).toBeDisabled();
  });

  it('pays without a number, and says when the student must log in again', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/pro/pay/mobile-money?plan=week');
    const checkout = new FakeCheckout('api', { ok: false, error: 'signed_out' });
    withAccount(<PayScreen method="mobile-money" planId="week" nowMs={NOW} checkout={checkout} />);
    await user.click(screen.getByRole('button', { name: 'Continue to Pesapal' }));
    expect(checkout.requests[0].phone).toBeNull();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Log in again to pay. Nothing was charged.');
    expect(within(alert).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent('/pro/pay/mobile-money?plan=week')}`,
    );
    expect(screen.getByRole('button', { name: 'Continue to Pesapal' })).toBeEnabled();
  });

  it('frees the button when the browser brings the page back', async () => {
    const user = userEvent.setup();
    withAccount(
      <PayScreen
        method="mobile-money"
        planId="week"
        nowMs={NOW}
        checkout={new FakeCheckout()}
        navigate={() => {}}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Continue to Pesapal' }));
    expect(screen.getByRole('button', { name: 'Opening Pesapal…' })).toBeDisabled();
    act(() => {
      const event = new Event('pageshow') as PageTransitionEvent;
      Object.defineProperty(event, 'persisted', { value: true });
      window.dispatchEvent(event);
    });
    expect(screen.getByRole('button', { name: 'Continue to Pesapal' })).toBeEnabled();
  });

  it('shows the confirm-email banner on the payment page', async () => {
    const account = new Account('a', 'N', 'nakato@gmail.com', false, '+256772123456');
    withAccount(
      <PayScreen method="card" planId="week" nowMs={NOW} checkout={new FakeCheckout()} />,
      account,
    );
    expect(await screen.findByText(/nakato@gmail\.com/)).toBeInTheDocument();
  });
});

describe('Card', () => {
  it('asks for renewal on the month plan, and continues to the partner page', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout('preview');
    const navigate = vi.fn();
    withAccount(
      <PayScreen
        method="card"
        planId="month"
        nowMs={NOW}
        checkout={checkout}
        navigate={navigate}
        renewals={new FakeRenewals()}
      />,
    );
    expect(screen.queryByLabelText(/Card number/)).not.toBeInTheDocument();
    expect(screen.getByText(/tick “Enable recurring”/)).toBeInTheDocument();
    expect(screen.getByText(/Preview: payments are not live/)).toBeInTheDocument();
    expect(
      screen.getByText(/We charge UGX 1,500 to this card on 12 Dec, then every month/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings, under Pro' })).toHaveAttribute(
      'href',
      '/settings#pro',
    );
    await user.click(screen.getByRole('switch', { name: 'Renew automatically' }));
    expect(screen.getByText(/Pro ends on 12 Dec and nothing more is charged/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay UGX 1,500' }));
    expect(checkout.requests[0]).toMatchObject({ method: 'card', autoRenew: false });
    expect(navigate).toHaveBeenCalledWith('https://pay.example/x');
  });

  it('pays once, with no switch, when a card already renews Pro', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout('api');
    const weekly = new RenewingPlan('s1', 'pro-week', 'Pro, 1 week', new Date(NOW));
    withAccount(
      <PayScreen
        method="card"
        planId="week"
        nowMs={NOW}
        checkout={checkout}
        navigate={vi.fn()}
        renewals={new FakeRenewals([weekly])}
      />,
    );
    expect(await screen.findByText(/Your card already renews Pro, 1 week/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay UGX 500' }));
    expect(checkout.requests[0]).toMatchObject({ method: 'card', autoRenew: false });
  });

  it('explains when the API says a card already renews', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout('api', { ok: false, error: 'already_renewing' });
    withAccount(
      <PayScreen
        method="card"
        planId="week"
        nowMs={NOW}
        checkout={checkout}
        renewals={new FakeRenewals()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Pay UGX 500' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your card already renews Pro');
  });

  it('charges the semester once, with no renewal switch', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout('api', { ok: false, error: 'partner_down' });
    withAccount(<PayScreen method="card" planId="semester" nowMs={NOW} checkout={checkout} />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByText(/Paid once\. Pro ends on 12 Mar/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay UGX 5,000' }));
    expect(checkout.requests[0].autoRenew).toBe(false);
    expect(await screen.findByRole('alert')).toHaveTextContent('Pesapal did not answer');
  });
});

describe('Bank', () => {
  it('continues to the partner page, with a way back to the other methods', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout('api', { ok: false, error: 'unavailable' });
    withAccount(<PayScreen method="bank" planId="semester" nowMs={NOW} checkout={checkout} />);
    expect(screen.getByRole('heading', { name: 'Pay from your bank' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Choose another way to pay' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=semester',
    );
    await user.click(screen.getByRole('button', { name: 'Continue to Pesapal' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Payments are not open yet');
  });
});

describe('ConfirmingScreen', () => {
  it('checks until the payment is confirmed, then says until when', async () => {
    const checkout = new FakeCheckout('api', undefined, [
      record('pending'),
      record('paid', { proUntil: '2026-12-12T09:00:00Z' }),
    ]);
    render(<ConfirmingScreen reference="pay-1" source={checkout} pollMs={10} />);
    expect(screen.getByRole('heading', { name: 'Confirming your payment' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toHaveFocus();
    expect(screen.getByText(/Pro, 1 month is paid\. Pro runs until 12 Dec/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to studying' })).toHaveAttribute('href', '/home');
    expect(checkout.lookups).toEqual(['pay-1', 'pay-1']);
  });

  it('offers to try again when the payment did not go through', async () => {
    const checkout = new FakeCheckout('api', undefined, [record('failed')]);
    render(<ConfirmingScreen reference="pay-1" source={checkout} />);
    expect(
      await screen.findByRole('heading', { name: 'The payment didn’t go through' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=month',
    );
  });

  it('says when a payment was refunded, or needs a person', async () => {
    const refunded = new FakeCheckout('api', undefined, [record('refunded')]);
    const { unmount } = render(<ConfirmingScreen reference="pay-1" source={refunded} />);
    expect(
      await screen.findByRole('heading', { name: 'This payment was refunded' }),
    ).toBeInTheDocument();
    unmount();
    const odd = new FakeCheckout('api', undefined, [record('on_hold')]);
    render(<ConfirmingScreen reference="pay-1" source={odd} />);
    expect(
      await screen.findByRole('heading', { name: 'We’re checking this payment' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get help' })).toHaveAttribute('href', '/help');
  });

  it('says it is slow after a while, and checks again when asked', async () => {
    const user = userEvent.setup();
    const checkout = new FakeCheckout('api', undefined, [
      { ok: false, error: 'network' },
      record('paid'),
    ]);
    render(<ConfirmingScreen reference="pay-1" source={checkout} giveUpMs={0} />);
    expect(
      await screen.findByRole('heading', { name: 'Still waiting for the confirmation' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toBeInTheDocument();
    expect(
      screen.getByText('Pro, 1 month is paid. Your Magezi credits are topped up.'),
    ).toBeInTheDocument();
  });

  it('asks to log in and come back, or says the payment is unknown', async () => {
    const out = new FakeCheckout('api', undefined, [{ ok: false, error: 'signed_out' }]);
    const { unmount } = render(<ConfirmingScreen reference="pay-1" source={out} />);
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent('/pro/confirming?OrderMerchantReference=pay-1')}`,
    );
    unmount();
    const missing = new FakeCheckout();
    render(<ConfirmingScreen reference="" source={missing} />);
    expect(screen.getByRole('heading', { name: 'We can’t find this payment' })).toBeInTheDocument();
    expect(missing.lookups).toEqual([]);
  });

  it('clicks through in the preview', async () => {
    const source = new PreviewCheckoutSource(0);
    const started = await source.start({ plan: catalog.find('week'), method: 'bank' });
    const url = new URL(started.ok ? started.redirectUrl : '/', 'http://x');
    render(
      <ConfirmingScreen
        reference={url.searchParams.get('OrderMerchantReference')!}
        source={source}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toBeInTheDocument();
    expect(screen.getByText(/Preview: payments are not live/)).toBeInTheDocument();
  });
});

describe('kept for later: in-app prompts and manual bank transfer', () => {
  it('Mobile Money prompt checks the number, waits for approval and switches Pro on', async () => {
    const user = userEvent.setup();
    render(
      <MobileMoneyPay plan={catalog.find('month')} source={instant()} nowMs={NOW} pollMs={10} />,
    );
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(screen.getByText('Enter a mobile number like 0772 123 456.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('MTN number'), '0752 123 456');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(screen.getByText(/That looks like an Airtel Money number/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Airtel Money' }));
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(await screen.findByRole('heading', { name: 'Check your phone' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toHaveFocus();
  });

  it('Mobile Money prompt can go back and use a different number', async () => {
    const user = userEvent.setup();
    render(<MobileMoneyPay plan={catalog.find('week')} source={never()} nowMs={NOW} />);
    await user.type(screen.getByLabelText('MTN number'), '772123456');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(await screen.findByText(/Waiting for approval/)).toHaveTextContent('2:00 left');
    await user.click(screen.getByRole('button', { name: 'Send the request again' }));
    await user.click(screen.getByRole('button', { name: 'Use a different number' }));
    expect(screen.getByLabelText('MTN number')).toBeInTheDocument();
  });

  it('Chipper asks for a tag, then waits for approval in Chipper', async () => {
    const user = userEvent.setup();
    withAccount(
      <PayScreen method="chipper" planId="week" nowMs={NOW} source={instant()} pollMs={10} />,
    );
    await user.type(screen.getByLabelText('Your Chipper tag'), 'x');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(screen.getByText(/Enter your Chipper tag/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Your Chipper tag'));
    await user.type(screen.getByLabelText('Your Chipper tag'), '@nakato.s');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(await screen.findByText('@nakato.s')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toBeInTheDocument();
  });

  it('Chipper lets the student change the tag while waiting', async () => {
    const user = userEvent.setup();
    withAccount(<PayScreen method="chipper" planId="week" nowMs={NOW} source={never()} />);
    await user.type(screen.getByLabelText('Your Chipper tag'), 'nakato');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    await screen.findByRole('heading', { name: 'Open Chipper' });
    await user.click(screen.getByRole('button', { name: 'Use a different tag' }));
    expect(screen.getByLabelText('Your Chipper tag')).toBeInTheDocument();
  });
});
