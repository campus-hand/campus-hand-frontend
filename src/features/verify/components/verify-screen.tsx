'use client';

import { IdCard, Mail } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { useResendCountdown } from '@/features/auth/components/auth-hooks';
import { Notice, SubmitButton } from '@/features/auth/components/auth-ui';
import { CodeField, TextField } from '@/features/auth/components/fields';
import { ResendCountdown } from '@/features/auth/models/otp-code';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { createVerifySource } from '../models/create-verify-source';
import {
  CODE_PROBLEMS,
  codeFieldError,
  emailFieldError,
  UniversityEmail,
  type VerificationStatus,
  type VerifyResult,
  type VerifySource,
  verifyProblemMessage,
} from '../models/verification';
import {
  Eyebrow,
  LoadErrorView,
  LoadingView,
  ModeratorNote,
  PickPlaceView,
  Shell,
  SignedOutView,
  useNext,
  VerifiedView,
} from './verify-parts';

type Failure = Extract<VerifyResult, { ok: false }>;
type Phase =
  | { kind: 'loading' }
  | { kind: 'signed_out' }
  | { kind: 'error' }
  | { kind: 'ready'; status: VerificationStatus };

/**
 * Verify you are a student (AUTH-08): a 6-digit code to the university email
 * on one of the institution's domains. Students without one go to the
 * student ID route (V3). Afterwards they go back where they came from.
 */
export function VerifyScreen({ source: sourceProp }: { source?: VerifySource }) {
  const next = useNext();
  const [source] = useState<VerifySource>(() => sourceProp ?? createVerifySource());
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [round, setRound] = useState(0);
  /** The email step again, after "Use a different email". */
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState<'send' | 'confirm' | null>(null);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    let live = true;
    void source.status().then((result) => {
      if (!live) return;
      if (result.ok) setPhase({ kind: 'ready', status: result.status });
      else setPhase({ kind: result.problem === 'signed_out' ? 'signed_out' : 'error' });
    });
    return () => {
      live = false;
    };
  }, [source, round]);

  const status = phase.kind === 'ready' ? phase.status : null;
  const pending = status?.pending ?? null;
  const sentAt = pending
    ? pending.resendAt.getTime() - ResendCountdown.WAIT_SECONDS * 1000
    : undefined;
  const countdown = useResendCountdown(sentAt);

  function settle(result: VerifyResult): boolean {
    if (result.ok) {
      setPhase({ kind: 'ready', status: result.status });
      setFailure(null);
      return true;
    }
    if (result.problem === 'signed_out') setPhase({ kind: 'signed_out' });
    return false;
  }

  async function sendCode(address: string, again: boolean) {
    if (busy) return;
    setBusy('send');
    setFailure(null);
    setResent(false);
    const result = await source.sendCode(address);
    setBusy(null);
    if (settle(result)) {
      setEditing(false);
      setCode('');
      setCodeError(undefined);
      if (again) setResent(true);
      window.requestAnimationFrame(() => document.getElementById('verify-code')?.focus());
      return;
    }
    if (!result.ok && result.problem === 'email_domain' && !again) {
      setEmailError(verifyProblemMessage(result));
      document.getElementById('verify-email')?.focus();
    } else if (!result.ok) {
      setFailure(result);
    }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const domains = status?.institution?.emailDomains ?? [];
    const error = emailFieldError(email, domains);
    setEmailError(error ?? undefined);
    if (error) {
      document.getElementById('verify-email')?.focus();
      return;
    }
    await sendCode(email, false);
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = codeFieldError(code);
    setCodeError(error ?? undefined);
    if (error) {
      document.getElementById('verify-code')?.focus();
      return;
    }
    setBusy('confirm');
    setFailure(null);
    setResent(false);
    const result = await source.confirm(code);
    setBusy(null);
    if (settle(result)) {
      window.scrollTo(0, 0);
      return;
    }
    if (result.ok) return;
    if (CODE_PROBLEMS.has(result.problem)) {
      setCodeError(verifyProblemMessage(result));
      document.getElementById('verify-code')?.focus();
    } else {
      setFailure(result);
      // The code is gone (place changed or email taken): back to the email step.
      if (result.problem === 'place_changed' || result.problem === 'email_in_use') {
        setRound((n) => n + 1);
      }
    }
  }

  const here = ReturnTo.append(SiteRoutes.verifyStudent, next);
  const studentIdHref = ReturnTo.append(SiteRoutes.verifyStudentId, next);

  if (phase.kind === 'loading') return <LoadingView />;
  if (phase.kind === 'signed_out') return <SignedOutView here={here} />;
  if (phase.kind === 'error' || !status) {
    return <LoadErrorView onRetry={() => setRound((n) => n + 1)} />;
  }
  if (status.verified) {
    return <VerifiedView status={status} next={next} studentIdHref={studentIdHref} />;
  }
  if (!status.institution) return <PickPlaceView here={here} />;

  const { institution } = status;
  const domains = institution.emailDomains;
  const photoWaiting = status.idCheck?.status === 'open';
  const failureNotice = failure ? (
    <Notice tone="error">{verifyProblemMessage(failure)}</Notice>
  ) : null;

  if (domains.length === 0) {
    return (
      <Shell>
        <Eyebrow />
        <h1 className="display text-[38px]">Use your student ID</h1>
        <p className="text-ink-2 text-[16px]">
          {institution.name} has no university email we can check yet. Send a photo of your student
          ID or admission letter instead.
        </p>
        <Link href={studentIdHref} className="btn btn-sun w-full">
          Use my student ID
        </Link>
        <ModeratorNote />
      </Shell>
    );
  }

  if (!pending || editing) {
    return (
      <Shell>
        <Eyebrow />
        {/* TODO(content): the canvas has only the code screen; this email step follows it. */}
        <div>
          <h1 className="display text-[38px]">Use your university email</h1>
          <p className="text-mute mt-2 text-[16px]">
            We send a 6-digit code to show that you study at {institution.name}.
          </p>
        </div>
        <form noValidate onSubmit={(e) => void submitEmail(e)} className="flex flex-col gap-5">
          {failureNotice}
          <TextField
            id="verify-email"
            label="University email"
            icon={Mail}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={`name@${domains[0]}`}
            hint={`It ends in ${UniversityEmail.domainsLabel(domains)}.`}
            error={emailError}
          />
          <SubmitButton pending={busy === 'send'} pendingLabel="Sending…">
            Email me a code
          </SubmitButton>
        </form>
        <StudentIdOption href={studentIdHref} waiting={photoWaiting} />
      </Shell>
    );
  }

  return (
    <Shell>
      <Eyebrow />
      <div>
        <h1 className="display text-[38px]">Check your university email</h1>
        <p className="text-mute mt-2 text-[16px]">
          We sent a 6-digit code to <b className="text-ink break-all">{pending.email}</b>
        </p>
      </div>
      <form noValidate onSubmit={(e) => void submitCode(e)} className="flex flex-col gap-5">
        {failureNotice}
        {resent ? <Notice tone="success">We sent a new code.</Notice> : null}
        <CodeField
          id="verify-code"
          label="Code"
          value={code}
          onValueChange={setCode}
          error={codeError}
        />
        <p className="text-mute flex min-h-11 flex-wrap items-center gap-x-1 text-[15.5px]">
          No email yet? Check spam, or{' '}
          {countdown.canResend() ? (
            <button
              type="button"
              className="text-link min-h-11 font-bold"
              disabled={busy !== null}
              onClick={() => void sendCode(pending.email, true)}
            >
              send again
            </button>
          ) : (
            <span>send again in {countdown.label()}</span>
          )}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="text-link min-h-11 font-bold"
            onClick={() => {
              setEmail(pending.email);
              setEmailError(undefined);
              setFailure(null);
              setEditing(true);
            }}
          >
            Use a different email
          </button>
        </p>
        {/* TODO(content): the canvas says "Verify and open the past paper"; this works from anywhere. */}
        <SubmitButton pending={busy === 'confirm'} pendingLabel="Checking…">
          Verify and continue
        </SubmitButton>
      </form>
      <StudentIdOption href={studentIdHref} waiting={photoWaiting} />
    </Shell>
  );
}

function StudentIdOption({ href, waiting }: { href: string; waiting: boolean }) {
  return (
    <section aria-label="No university email" className="panel flex gap-3 p-4">
      <span className="bg-note-bg text-link grid size-10 flex-none place-items-center rounded-[12px]">
        <IdCard className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        {waiting ? (
          <p className="text-[15.5px]">
            A moderator is checking your photo.{' '}
            <Link href={href} className="text-link font-bold">
              See your student ID check
            </Link>
          </p>
        ) : (
          <>
            <p className="text-[15.5px]">
              No university email?{' '}
              <Link href={href} className="text-link font-bold">
                Use your student ID or admission letter
              </Link>
            </p>
            <ModeratorNote />
          </>
        )}
      </div>
    </section>
  );
}
