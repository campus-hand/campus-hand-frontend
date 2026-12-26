'use client';

import { Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import { authContent } from '../content/auth-content';
import { EmailChange } from '../models/email-change';
import { systemClock } from '../models/otp-code';
import { ReturnTo } from '../models/return-to';
import {
  useAccount,
  useAuthBotChecking,
  useAuthClient,
  useAuthFlow,
  useRequest,
  useReturnTo,
} from './auth-hooks';
import { AuthCard, AuthHeading, BackLink, PreviewTips, SubmitButton } from './auth-ui';
import { TextField } from './fields';
import { ErrorNotice, MissingStep } from './screen-parts';

const copy = authContent.changeEmail;

/**
 * "Wrong email? Change it": someone signed in whose email was never confirmed
 * (they confirmed by SMS) types the right address. The API swaps it and emails
 * a code there, then the code screen confirms it and goes back to the page.
 */
export function ChangeEmailScreen() {
  const client = useAuthClient();
  const checking = useAuthBotChecking();
  const account = useAccount();
  const router = useRouter();
  const returnTo = useReturnTo();
  const { store } = useAuthFlow();
  const save = useRequest();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string>();

  // Not read yet: keep the card empty rather than flash "Log in first".
  if (account === undefined) return <AuthCard>{null}</AuthCard>;
  if (account === null) {
    return (
      <MissingStep
        title={copy.signedOutTitle}
        text={copy.signedOutText}
        actionHref={ReturnTo.append(SiteRoutes.login, returnTo)}
        actionLabel={authContent.logIn.submit}
      />
    );
  }
  if (!account.needsEmailConfirmation) {
    return (
      <MissingStep
        title={copy.confirmedTitle}
        text={copy.confirmedText}
        actionHref={returnTo}
        actionLabel={copy.back}
      />
    );
  }
  const current = account.email;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = EmailChange.check(current, email);
    if (!checked.ok) {
      setFieldError(checked.error === 'same' ? copy.same : authContent.fieldErrors.emailInvalid);
      document.getElementById('change-email')?.focus();
      return;
    }
    setFieldError(undefined);
    const result = await save.run(() => client.changeEmail({ newEmail: checked.value }), {
      holdOnSuccess: true,
    });
    if (!result.ok) return;
    // The API has emailed the code already: go straight to entering it.
    store?.start({
      email: checked.value,
      channel: 'email',
      reason: 'confirm',
      codeSentAt: systemClock.now(),
    });
    router.push(ReturnTo.append(SiteRoutes.verifyEmail, returnTo));
  }

  return (
    <AuthCard>
      <BackLink href={returnTo}>{copy.back}</BackLink>
      <AuthHeading title={copy.title}>
        {copy.leadBefore} <b className="text-ink break-all">{current}</b>. {copy.lead}
      </AuthHeading>
      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <TextField
          id="change-email"
          label={copy.label}
          icon={Mail}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={copy.placeholder}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setFieldError(undefined);
          }}
          error={fieldError}
        />
        <ErrorNotice error={save.error} />
        <SubmitButton pending={save.pending} pendingLabel={copy.submitting} checking={checking}>
          {copy.submit}
        </SubmitButton>
      </form>
      {client.mode === 'preview' ? <PreviewTips /> : null}
    </AuthCard>
  );
}
