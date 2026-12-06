import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PlanCatalog } from '../models/plan';
import { PreviewPaymentSource } from '../models/preview-payment-source';
import { ChooseMethodScreen } from './choose-method-screen';
import { PayScreen } from './pay-screen';
import { ProScreen } from './pro-screen';

const NOW = Date.parse('2026-11-12T09:00:00Z');
const instant = () => new PreviewPaymentSource(0);
const never = () => new PreviewPaymentSource(10 * 60 * 1000);

describe('ProScreen', () => {
  it('says the free questions are used up and compares Free with Pro', () => {
    render(
      <ProScreen
        planId="month"
        credits={{ left: 0, perDay: 3 }}
        isPro={false}
        nowMs={NOW}
        source={never()}
      />,
    );
    expect(screen.getByText("Today's 3 free questions are used up")).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Keep studying with no daily limit' }),
    ).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Free and Pro compared' });
    const offline = within(table).getByRole('row', { name: /Offline reading/ });
    expect(offline).toHaveTextContent('NoYes');
    expect(screen.getByRole('radio', { name: /1 month/ })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Choose how to pay' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=month',
    );
  });

  it('changes the plan, the pay link and the panel total', async () => {
    const user = userEvent.setup();
    render(
      <ProScreen
        planId="month"
        credits={{ left: 2, perDay: 3 }}
        isPro={false}
        nowMs={NOW}
        source={never()}
      />,
    );
    expect(screen.getByText('2 of 3 free questions left today')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Whole semester/ }));
    expect(screen.getByRole('link', { name: 'Choose how to pay' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=semester',
    );
    const panel = screen.getByRole('complementary', { name: 'Pay with' });
    expect(within(panel).getByText('Pro, whole semester')).toBeInTheDocument();
    expect(within(panel).getByText('UGX 5,000')).toBeInTheDocument();

    await user.click(within(panel).getByRole('radio', { name: /Bank transfer/ }));
    expect(
      await within(panel).findByRole('heading', { name: 'Send exactly UGX 5,000' }),
    ).toBeInTheDocument();
  });

  it('tells a Pro student they have it', () => {
    render(
      <ProScreen
        planId="week"
        credits={{ left: 3, perDay: 3 }}
        isPro
        nowMs={NOW}
        source={never()}
      />,
    );
    expect(screen.getByText('You have Pro')).toBeInTheDocument();
  });
});

describe('ChooseMethodScreen', () => {
  it('links every way to pay for the chosen plan', () => {
    render(<ChooseMethodScreen plan={new PlanCatalog().find('week')} />);
    expect(screen.getByText('UGX 500')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mobile Money/ })).toHaveAttribute(
      'href',
      '/pro/pay/mobile-money?plan=week',
    );
    expect(screen.getByRole('link', { name: /Bank transfer/ })).toHaveAttribute(
      'href',
      '/pro/pay/bank?plan=week',
    );
    expect(screen.getByRole('link', { name: 'Back to Pro' })).toHaveAttribute(
      'href',
      '/pro?plan=week',
    );
    expect(screen.getByText(/never sees your card number or PIN/)).toBeInTheDocument();
  });
});

describe('Mobile Money', () => {
  it('checks the number, waits for approval and switches Pro on', async () => {
    const user = userEvent.setup();
    render(
      <PayScreen method="mobile-money" planId="month" nowMs={NOW} source={instant()} pollMs={10} />,
    );
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(screen.getByText('Enter a mobile number like 0772 123 456.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('MTN number'), '0752 123 456');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(screen.getByText(/That looks like an Airtel Money number/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Airtel Money' }));
    expect(screen.getByLabelText('Airtel number')).toHaveValue('0752 123 456');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(await screen.findByRole('heading', { name: 'Check your phone' })).toBeInTheDocument();
    expect(screen.getByText('0752 123 456')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toHaveFocus();
    expect(screen.getByText(/runs until 12 Dec/)).toBeInTheDocument();
  });

  it('can go back and use a different number', async () => {
    const user = userEvent.setup();
    render(<PayScreen method="mobile-money" planId="week" nowMs={NOW} source={never()} />);
    await user.type(screen.getByLabelText('MTN number'), '772123456');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(await screen.findByText(/Waiting for approval/)).toHaveTextContent('2:00 left');
    await user.click(screen.getByRole('button', { name: 'Send the request again' }));
    await user.click(screen.getByRole('button', { name: 'Use a different number' }));
    expect(screen.getByLabelText('MTN number')).toBeInTheDocument();
  });
});

describe('Chipper Cash', () => {
  it('asks for a tag, then waits for approval in Chipper', async () => {
    const user = userEvent.setup();
    render(<PayScreen method="chipper" planId="week" nowMs={NOW} source={instant()} pollMs={10} />);
    await user.type(screen.getByLabelText('Your Chipper tag'), 'x');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(screen.getByText(/Enter your Chipper tag/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Your Chipper tag'));
    await user.type(screen.getByLabelText('Your Chipper tag'), '@nakato.s');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    expect(await screen.findByText('@nakato.s')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Pro is on' })).toBeInTheDocument();
  });

  it('lets the student change the tag while waiting', async () => {
    const user = userEvent.setup();
    render(<PayScreen method="chipper" planId="week" nowMs={NOW} source={never()} />);
    await user.type(screen.getByLabelText('Your Chipper tag'), 'nakato');
    await user.click(screen.getByRole('button', { name: 'Send payment request' }));
    await screen.findByRole('heading', { name: 'Open Chipper' });
    await user.click(screen.getByRole('button', { name: 'Use a different tag' }));
    expect(screen.getByLabelText('Your Chipper tag')).toBeInTheDocument();
  });
});

describe('Card', () => {
  it('explains renewal, and says card payments are not open yet', async () => {
    const user = userEvent.setup();
    render(<PayScreen method="card" planId="month" nowMs={NOW} source={never()} />);
    expect(screen.queryByLabelText(/Card number/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/We charge UGX 1,500 to this card on 12 Dec, then every month/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Renew automatically' }));
    expect(screen.getByText(/Pro ends on 12 Dec and nothing more is charged/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay UGX 1,500' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Nothing was charged');
  });

  it('sends the student to the partner page when there is one', async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const source = never();
    source.startCard = async () => ({ redirectUrl: 'https://pay.example/checkout' });
    render(<PayScreen method="card" planId="week" nowMs={NOW} source={source} />);
    await user.click(screen.getByRole('button', { name: 'Pay UGX 500' }));
    expect(assign).toHaveBeenCalledWith('https://pay.example/checkout');
    vi.unstubAllGlobals();
  });
});

describe('Bank transfer', () => {
  it('shows the account and a reference, then watches for the transfer', async () => {
    const user = userEvent.setup();
    render(<PayScreen method="bank" planId="semester" nowMs={NOW} source={never()} />);
    expect(screen.getByRole('heading', { name: 'Send exactly UGX 5,000' })).toBeInTheDocument();
    const reference = await screen.findByText(/^CH-/);
    expect(screen.getByRole('button', { name: 'Copy reference' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Choose another way to pay' })).toHaveAttribute(
      'href',
      '/pro/pay?plan=semester',
    );
    await user.click(screen.getByRole('button', { name: 'Copy reference' }));
    await user.click(screen.getByRole('button', { name: "I've sent the money" }));
    expect(await screen.findByRole('heading', { name: "We're watching for it" })).toHaveFocus();
    expect(screen.getByText(reference.textContent!)).toBeInTheDocument();
  });
});
