'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import { authContent, authErrorMessage } from '../content/auth-content';
import { CodeDetails } from '../models/auth-forms';
import type { CodeChannel } from '../models/auth-flow-store';
import { UgandaPhoneNumber } from '../models/contact';
import { systemClock } from '../models/otp-code';
import { ReturnTo } from '../models/return-to';
import {
  useAuthBotChecking,
  useAuthClient,
  useAuthFlow,
  useRequest,
  useResendCountdown,
  useReturnTo,
} from './auth-hooks';
import {
  AuthCard,
  AuthHeading,
  BackLink,
  Notice,
  PreviewTips,
  StepIndicator,
  SubmitButton,
} from './auth-ui';
import { CodeField } from './fields';
import { ErrorNotice, MissingStep, ResendRow } from './screen-parts';

const copy = authContent.verify;
const CODE_ERRORS = new Set(['invalid_code', 'expired_code', 'too_many_attempts']);

/** Step 2 of sign-up: the 6-digit code from the email (or SMS). */
export function VerifyEmailScreen() {
  const client = useAuthClient();
  const checking = useAuthBotChecking();
  const router = useRouter();
  const returnTo = useReturnTo();
  const { flow, store } = useAuthFlow();
  const verify = useRequest();
  const resend = useRequest();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [resent, setResent] = useState(false);
  const countdown = useResendCountdown(flow?.codeSentAt);

  if (flow === null || (flow && !flow.email)) {
    return (
      <MissingStep
        title={copy.missingTitle}
        text={copy.missingText}
        actionHref={ReturnTo.append(SiteRoutes.signup, returnTo)}
        actionLabel={authContent.signUp.submit}
      />
    );
  }

  const email = flow?.email ?? '';
  const phone = flow?.phone ? UgandaPhoneNumber.parse(flow.phone) : null;
  const channel: CodeChannel = flow?.channel === 'sms' && phone ? 'sms' : 'email';
  const fromLogIn = flow?.reason === 'unverified';
  /** Signed in already and confirming the email from the app's nudge. */
  const confirming = flow?.reason === 'confirm';
  const other: CodeChannel | null = confirming
    ? null
    : channel === 'sms'
      ? 'email'
      : phone
        ? 'sms'
        : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = CodeDetails.check({ code });
    if (!checked.ok) {
      setCodeError(checked.errors.code);
      document.getElementById('verify-code')?.focus();
      return;
    }
    setCodeError(undefined);
    const result = await verify.run(
      () => client.verifyContact({ channel, email, phone: phone?.e164, code: checked.value }),
      { holdOnSuccess: true },
    );
    if (!result.ok) {
      if (CODE_ERRORS.has(result.error)) {
        setCodeError(authErrorMessage(result.error, result.retryAfterSeconds));
        document.getElementById('verify-code')?.focus();
      }
      return;
    }
    store?.clear();
    // A first confirmation goes on to pick a place (skipped if one is saved);
    // confirming an email later from the app's nudge goes straight back.
    router.replace(confirming ? returnTo : SiteRoutes.placeAfterSignUp(returnTo));
  }

  async function sendCode(via: CodeChannel) {
    const firstCode = flow?.codeSentAt === undefined;
    setResent(false);
    const result = await resend.run(() =>
      client.sendVerificationCode({ channel: via, email, phone: phone?.e164 }),
    );
    if (!result.ok) return;
    store?.update({ channel: via, codeSentAt: systemClock.now() });
    setCode('');
    setCodeError(undefined);
    if (firstCode) {
      // The code form replaces the "Email me a code" button: put the cursor in it.
      window.requestAnimationFrame(() => document.getElementById('verify-code')?.focus());
    } else {
      setResent(true);
    }
  }

  const backHref = confirming
    ? returnTo
    : ReturnTo.append(fromLogIn ? SiteRoutes.login : SiteRoutes.signup, returnTo);
  const changeHref = `${ReturnTo.append(SiteRoutes.signup, returnTo)}#${channel === 'sms' ? 'phone' : 'email'}`;
  const verifyError = verify.error && !CODE_ERRORS.has(verify.error.code) ? verify.error : null;

  // From the nudge, nothing has been sent yet: send the code from here, where
  // the bot check (if Cloudflare asks for one) has its slot.
  if (confirming && flow?.codeSentAt === undefined) {
    return (
      <AuthCard>
        <BackLink href={backHref}>{copy.back}</BackLink>
        <AuthHeading title={copy.confirmTitle}>
          {copy.confirmLeadBefore} <b className="text-ink break-all">{email}</b>
          {copy.confirmLeadAfter}
        </AuthHeading>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void sendCode('email');
          }}
          className="flex flex-col gap-6"
        >
          <ErrorNotice error={resend.error} />
          <SubmitButton
            pending={resend.pending}
            pendingLabel={copy.confirmSending}
            checking={checking}
          >
            {copy.confirmSend}
          </SubmitButton>
        </form>
        <p className="text-mute text-[16px]">
          {authContent.emailNudge.wrongEmail}{' '}
          <a href={ReturnTo.append(SiteRoutes.changeEmail, returnTo)} className="auth-link">
            {copy.changeIt}
          </a>
        </p>
        {client.mode === 'preview' ? <PreviewTips /> : null}
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <BackLink href={backHref}>{copy.back}</BackLink>
      <div className="flex flex-col gap-3">
        {fromLogIn || confirming ? null : <StepIndicator step={2} of={2} label={copy.step} />}
        <AuthHeading
          title={
            confirming ? copy.confirmTitle : channel === 'sms' ? copy.titleSms : copy.titleEmail
          }
        >
          {channel === 'sms' ? copy.sentSmsBefore : copy.sentEmailBefore}{' '}
          <b className="text-ink break-all">{channel === 'sms' ? phone?.display() : email}</b>
          {copy.sentAfter}
        </AuthHeading>
      </div>
      {fromLogIn ? <Notice>{copy.unverifiedNote}</Notice> : null}
      {/* Everyone who signs up reads this, so the screen never says whether an account exists. */}
      {!fromLogIn && !confirming && channel === 'email' ? (
        <Notice>{copy.existingNote}</Notice>
      ) : null}

      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <CodeField
          id="verify-code"
          label={copy.codeLabel}
          value={code}
          onValueChange={(value) => {
            setCode(value);
            setCodeError(undefined);
          }}
          error={codeError}
        />
        <ErrorNotice error={verifyError} />
        <SubmitButton pending={verify.pending} pendingLabel={copy.submitting}>
          {copy.submit}
        </SubmitButton>
      </form>

      <ResendRow
        countdown={countdown}
        pending={resend.pending}
        checking={checking}
        onResend={() => sendCode(channel)}
        aside={
          other ? (
            <button
              type="button"
              className="auth-link min-h-11"
              onClick={() => sendCode(other)}
              disabled={resend.pending || checking}
            >
              {other === 'sms' ? copy.useSms : copy.useEmail}
            </button>
          ) : null
        }
      />
      {resent ? (
        <Notice tone="success">{channel === 'sms' ? copy.resentSms : copy.resent}</Notice>
      ) : null}
      <ErrorNotice error={resend.error} />

      {confirming ? (
        // Signed in already: fixing a typo swaps the account's email (not a new sign-up).
        <Notice>
          {copy.confirmHelpBefore}{' '}
          <a href={ReturnTo.append(SiteRoutes.changeEmail, returnTo)} className="auth-link">
            {copy.changeIt}
          </a>
          .
        </Notice>
      ) : (
        <Notice>
          {channel === 'sms' ? (
            <>
              {copy.helpSmsBefore}{' '}
              <a href={ReturnTo.append(SiteRoutes.login, returnTo)} className="auth-link">
                {copy.helpSmsLogIn}
              </a>{' '}
              {copy.helpSmsAfter} {copy.wrongNumber}
            </>
          ) : (
            copy.helpEmailBefore
          )}{' '}
          <a href={changeHref} className="auth-link">
            {copy.changeIt}
          </a>
          .
        </Notice>
      )}
      {client.mode === 'preview' ? <PreviewTips /> : null}
    </AuthCard>
  );
}
