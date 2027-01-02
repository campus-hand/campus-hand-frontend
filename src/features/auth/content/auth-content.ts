import type { AuthErrorCode } from '../models/auth-client';
import { emailNudgeContent } from './email-nudge-content';

/**
 * Copy for the sign-up, log-in and password screens: the design canvas, plus
 * lines for the states it does not show (errors, loading, SMS, empty states),
 * approved by the owner.
 */
export const authContent = {
  brandPanel: {
    signTitle: ['Pass every', 'course unit.'],
    signNote: 'Free to join. Pay only if you want more.',
    features: [
      {
        icon: 'notes',
        text: 'Notes and past papers for every course unit you are doing this semester',
      },
      { icon: 'magezi', text: 'Magezi explains pages, quizzes you and plans your revision' },
      { icon: 'people', text: 'Tutors and classmates from your own campus' },
    ],
  },

  signUp: {
    title: 'Create your account',
    lead: 'Free notes, past papers and Magezi for your university. Takes a minute.',
    google: 'Sign up with Google',
    divider: 'or with your email',
    nameLabel: 'Full name',
    emailLabel: 'Email',
    emailPlaceholder: 'you@gmail.com',
    emailHint: 'Any email works. You can verify as a student later.',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least 8 characters',
    phoneLabel: 'Phone',
    phoneOptional: '(optional)',
    phonePlaceholder: '7XX XXX XXX',
    phoneHint: 'For codes by SMS if email is slow. Never shown to others.',
    submit: 'Create account',
    submitting: 'Creating your account…',
    consentBefore: 'By creating an account you agree to the',
    consentAnd: 'and',
    consentAfter: '. Magezi may learn from your questions; turn it off any time in Settings.',
    terms: 'Terms & Conditions',
    privacy: 'Privacy Policy',
    haveAccount: 'Already have an account?',
    logIn: 'Log in',
  },

  verify: {
    step: 'Step 2 of 2',
    back: 'Back',
    titleEmail: 'Check your email',
    titleSms: 'Check your phone',
    sentEmailBefore: 'We sent a 6-digit code to',
    sentSmsBefore: 'We sent a 6-digit code by SMS to',
    sentAfter: '. It works for 10 minutes.',
    existingNote:
      'If this email already has a Campus Hand account, we emailed it a link to log in instead of a code.',
    unverifiedNote:
      'Confirm your email to finish setting up your account. We just sent you a new code.',
    codeLabel: 'Code',
    submit: 'Confirm and continue',
    submitting: 'Checking the code…',
    resendIn: 'Resend in',
    resend: 'Resend code',
    resent: 'New code sent.',
    // Never claims a text went out: the API answers the same when it sends none.
    resentSms: 'If we can text this number, a code is on its way.',
    useSms: 'Send by SMS instead',
    useEmail: 'Send by email instead',
    helpEmailBefore: 'Not there? Check Spam and Promotions. Wrong email?',
    helpSmsBefore:
      'No text after a minute? Check your email too, we may have sent you a message there. You can also get the code by email, or',
    helpSmsLogIn: 'log in',
    helpSmsAfter: 'if you already have an account.',
    wrongNumber: 'Wrong number?',
    changeIt: 'Change it',
    // From the app's "Confirm your email" nudge (signed in, email not confirmed yet).
    confirmTitle: 'Confirm your email',
    confirmLeadBefore: 'We will email a 6-digit code to',
    confirmLeadAfter: '. Enter it on the next step.',
    confirmSend: 'Email me a code',
    confirmSending: 'Sending the code…',
    confirmHelpBefore: 'Not there? Check Spam and Promotions. Wrong email?',
    missingTitle: 'Start again',
    missingText:
      "We can't tell which email to check on this device. Sign up again, or log in if you already have an account.",
  },

  /** Panel at the top of the app for someone signed in whose email is not confirmed. */
  emailNudge: emailNudgeContent,

  /** Fixing a typo in an email that was never confirmed (from the nudge or the code screen). */
  changeEmail: {
    title: 'Change your email',
    leadBefore: 'Now:',
    lead: "Type the right address. We'll email a 6-digit code to it.",
    label: 'New email',
    placeholder: 'you@gmail.com',
    same: "That's the email you have now. Type the right one.",
    submit: 'Save and send code',
    submitting: 'Saving…',
    back: 'Back',
    signedOutTitle: 'Log in first',
    signedOutText: 'Log in to change the email on your account.',
    confirmedTitle: 'Your email is confirmed',
    confirmedText:
      "It's confirmed already, so it can't be changed here. Ask us for help if it's wrong.",
  },

  logIn: {
    title: 'Welcome back',
    lead: 'Log in to your shelf, notes and Magezi.',
    google: 'Continue with Google',
    divider: 'or with your email',
    identifierLabel: 'Email or phone',
    identifierPlaceholder: 'you@gmail.com or 7XX XXX XXX',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least 8 characters',
    remember: 'Keep me logged in',
    forgot: 'Forgot password?',
    submit: 'Log in',
    submitting: 'Logging in…',
    oneDevice: 'One device at a time. Logging in here may ask to sign out your other device.',
    newHere: 'New to Campus Hand?',
    createAccount: 'Create an account',
  },

  otherDevice: {
    title: ["You're signed in", 'on another device'],
    lead: 'Campus Hand stays on one device at a time, so your offline notes stay safe.',
    instructionBefore: 'To sign it out and continue here, enter the code we sent to',
    instructionSmsBefore: 'To sign it out and continue here, enter the code we texted to',
    fallbackContact: 'your email',
    instructionAfter: ". You don't need the other phone.",
    codeLabel: 'Code',
    submit: 'Sign out the other device and continue',
    submitting: 'Signing out the other device…',
    cancel: 'Cancel, stay signed out here',
    warningBefore: 'Offline notes on the other device are removed. Not you?',
    resetLink: 'Reset your password',
    missingText: 'This page opens after you log in. Log in again to continue.',
    missingAction: 'Back to log in',
  },

  forgot: {
    back: 'Back to log in',
    title: 'Forgot your password?',
    lead: "Enter the email or phone on your account. We'll send a 6-digit code to reset it.",
    identifierLabel: 'Email or phone',
    identifierPlaceholder: 'you@gmail.com or 7XX XXX XXX',
    submit: 'Send reset code',
    submitting: 'Sending the code…',
    safety: 'For your safety we show the same message whether or not an account exists.',
    googleBefore: 'Signed up with Google?',
    google: 'Continue with Google',
  },

  reset: {
    back: 'Back',
    title: 'Set a new password',
    sentBefore: 'Code sent to',
    sentSmsAfter: ' by SMS',
    codeLabel: 'Code',
    passwordLabel: 'New password',
    passwordPlaceholder: 'At least 8 characters',
    submit: 'Save and log in',
    submitting: 'Saving…',
    signOutNote: "Saving signs you out everywhere else. We'll email you that the password changed.",
    missingText: 'Ask for a reset code first, then come back to set your new password.',
    missingAction: 'Get a reset code',
  },

  fieldErrors: {
    nameRequired: 'Enter your full name.',
    emailInvalid: 'Enter an email like you@gmail.com.',
    identifierInvalid: 'Enter your email, or a mobile number like 772 123 456.',
    phoneInvalid: 'Enter a mobile number like 772 123 456.',
    passwordRequired: 'Enter your password.',
    codeIncomplete: 'Enter all 6 digits of the code.',
  },

  botCheck: {
    /** On a submit button while the bot-check token is on its way. */
    checking: 'Checking…',
  },
  errors: {
    invalid_credentials:
      "That email or phone and password don't match. Check them, or reset your password.",
    // One message for both, so a code's state isn't given away.
    invalid_code:
      'That code is incorrect or has expired. Check the newest message, or send a new code.',
    expired_code:
      'That code is incorrect or has expired. Check the newest message, or send a new code.',
    too_many_attempts: 'Too many tries. Wait a few minutes, then try again.',
    weak_password: 'Choose a stronger password. A short phrase you can remember works well.',
    invalid_phone: 'Enter a Ugandan mobile number like 772 123 456.',
    bot_check: "We couldn't check that you're a person. Refresh the page and try again.",
    not_available: "This isn't switched on yet. Please use your email for now.",
    signed_out: 'Log in first, then try again.',
    email_confirmed: "Your email is confirmed already, so it can't be changed here.",
    network: "We couldn't reach Campus Hand. Check your connection and try again.",
    unknown: 'Something went wrong on our side. Please try again.',
  } satisfies Record<AuthErrorCode, string>,

  // Shown on the log-in page when Google sends the student back with ?error=.
  googleErrors: {
    account_not_linked:
      'This email already has a Campus Hand account. Log in the way you did before, with your email or phone and password.',
    other: "We couldn't sign you in with Google. Please try again, or log in with your email.",
  },

  // Only shown on staging/preview builds (see PreviewAuthClient).
  preview: {
    summary: 'Preview mode: nothing is saved',
    tips: [
      'Any code is wrong except 123456. 000000 has expired; 999999 is too many tries.',
      'A password starting with "wrong" does not match.',
      'Log in with "unverified" in the email to confirm it first, or "busy" to meet the other-device screen.',
    ],
  },
} as const;

/** Error line for a failed request; adds the wait time when the server gives one. */
export function authErrorMessage(error: AuthErrorCode, retryAfterSeconds?: number): string {
  if (error === 'too_many_attempts' && retryAfterSeconds) {
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return `Too many tries. Wait ${minutes} minute${minutes === 1 ? '' : 's'}, then try again.`;
  }
  return authContent.errors[error];
}

/** Message for the ?error= code Google sign-in comes back with; deliberately general. */
export function googleErrorMessage(code: string): string {
  return code.toLowerCase() === 'account_not_linked'
    ? authContent.googleErrors.account_not_linked
    : authContent.googleErrors.other;
}
