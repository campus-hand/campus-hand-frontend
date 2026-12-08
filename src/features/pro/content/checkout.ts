import type { CheckoutError } from '../models/checkout';

/**
 * Copy for paying on the partner's page and coming back. "Continue to
 * Pesapal" is the owner's decision; the rest is TODO(content).
 */
export const checkoutContent = {
  continueLabel: 'Continue to Pesapal',
  opening: 'Opening Pesapal…',
  secureNote:
    'You pay on Pesapal’s secure page, our payment partner. Campus Hand never sees your PIN or card number.',
  mobileMoney: {
    numberLabel: 'Mobile Money number',
    numberHint: 'Optional. We fill it in on Pesapal’s page for you.',
    numberError: 'Enter a mobile number like 0772 123 456, or leave it empty.',
    steps: [
      'Continue to Pesapal, our payment partner.',
      'Choose MTN MoMo or Airtel Money and approve with your PIN.',
      'You come back here and Pro switches on.',
    ],
    footnote: 'Mobile Money does not renew by itself. We remind you 2 days before Pro ends.',
  },
  bank: {
    heading: 'Pay from your bank',
    body: 'Pesapal shows the banks and mobile banking you can pay from.',
    steps: [
      'Continue to Pesapal, our payment partner.',
      'Choose your bank and follow its steps.',
      'Pro switches on once your bank confirms the payment.',
    ],
    footnote: 'Your bank may charge its own fee.',
  },
  card: {
    oneOff: (ends: string) =>
      `Paid once. Pro ends on ${ends} and nothing more is charged. We remind you 2 days before.`,
  },
  errors: {
    signed_out: 'Log in again to pay. Nothing was charged.',
    unavailable: 'Payments are not open yet. Nothing was charged.',
    partner_down: 'Pesapal did not answer. Nothing was charged. Try again in a minute.',
    rejected: 'That did not go through. Check the details and try again.',
    network: 'You seem to be offline. Check your connection and try again.',
  } satisfies Record<CheckoutError, string>,
  logInToPay: 'Log in',
  confirming: {
    checkingTitle: 'Confirming your payment',
    checkingBody: 'This takes a few seconds. Keep this page open.',
    paidTitle: 'Pro is on',
    paidUntil: (plan: string, ends: string) =>
      `${plan} is paid. Pro runs until ${ends}. Ask Magezi as much as you need.`,
    paidNoDate: (plan: string) => `${plan} is paid. Ask Magezi as much as you need.`,
    backToStudying: 'Back to studying',
    notPaidTitle: 'The payment didn’t go through',
    notPaidBody: 'Nothing was charged. You can try again, or choose another way to pay.',
    tryAgain: 'Try again',
    returnedTitle: (refunded: boolean) =>
      refunded ? 'This payment was refunded' : 'This payment was reversed',
    returnedBody: 'The money went back to you, so this payment does not give you Pro.',
    reviewTitle: 'We’re checking this payment',
    reviewBody:
      'Something about it needs a person to look at it. We will sort it out and let you know.',
    slowTitle: 'Still waiting for the confirmation',
    slowBody:
      'If you paid, Pro switches on by itself once it is confirmed, even if you leave this page.',
    checkAgain: 'Check again',
    signedOutTitle: 'Log in to see this payment',
    signedOutBody: 'Your payment is safe. Log in and we will bring you back here.',
    notFoundTitle: 'We can’t find this payment',
    notFoundBody: 'If you paid, Pro switches on by itself once the payment is confirmed.',
    getHelp: 'Get help',
    seePro: 'See Pro plans',
  },
} as const;
