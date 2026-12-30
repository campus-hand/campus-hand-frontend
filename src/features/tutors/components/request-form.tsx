'use client';

import { Plus, X } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useId, useState } from 'react';
import { Notice, SubmitButton } from '@/features/auth/components/auth-ui';
import { FieldError, SelectField } from '@/features/upload/components/form-bits';
import { SiteRoutes } from '@/lib/routes';
import { RequestDraft } from '../models/drafts';
import { PROBLEM_MESSAGES, type TutoringProblem, type TutorSource } from '../models/tutoring';
import { firstNameOf, type TutorProfile } from '../models/tutors';

/**
 * Ask a tutor for help: the course unit, what you need and up to 3 times that
 * suit you. The tutor has 48 hours to answer; when they accept, their WhatsApp
 * or phone shows in My tutoring and you agree the time and fee there.
 */
export function RequestForm({
  tutor,
  unitCode,
  source,
}: {
  tutor: TutorProfile;
  /** The course unit chosen on the list, if the tutor covers it. */
  unitCode: string;
  source: TutorSource;
}) {
  const id = useId();
  const name = firstNameOf(tutor);
  const start = tutor.units.find((u) => u.code === unitCode) ?? tutor.units[0];
  const [draft, setDraft] = useState(() => RequestDraft.start(start?.id ?? ''));
  const [showErrors, setShowErrors] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<TutoringProblem | null>(null);
  const [sent, setSent] = useState(false);
  const errors = showErrors ? draft.errors() : {};

  if (!tutor.takingRequests) {
    return <Notice>{PROBLEM_MESSAGES.not_taking}</Notice>;
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <h3 className="display text-[30px]">Request sent</h3>
        <p className="text-[16.5px]">
          {name} has 48 hours to answer. If they accept, their WhatsApp or phone number shows in My
          tutoring, and you agree the time and the fee with them there.
        </p>
        <Link href={SiteRoutes.myTutoring} className="btn btn-ink self-start">
          See my requests
        </Link>
      </div>
    );
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(draft.errors()).length > 0) return;
    setPending(true);
    setProblem(null);
    const result = await source.sendRequest(tutor.id, draft.input());
    setPending(false);
    if (result.ok) setSent(true);
    else setProblem(result.problem);
  }

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={(e) => void send(e)}>
      {tutor.units.length > 1 ? (
        <SelectField
          id={`${id}-unit`}
          label="Which course unit?"
          value={draft.courseUnitId}
          onChange={(v) => setDraft((d) => d.withUnit(v))}
          options={tutor.units.map((u) => ({ value: u.id, label: `${u.code} ${u.title}` }))}
          placeholder="Choose a course unit"
          error={errors.unit}
        />
      ) : start ? (
        <p className="text-[16px]">
          <strong>{start.code}</strong> {start.title}
        </p>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <label htmlFor={`${id}-message`} className="text-[16px] font-bold">
          What do you need help with?
        </label>
        <div className="field field-area" data-invalid={errors.message ? '' : undefined}>
          <textarea
            id={`${id}-message`}
            rows={4}
            value={draft.message}
            maxLength={RequestDraft.MESSAGE_MAX}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={errors.message ? `${id}-message-error` : undefined}
            onChange={(e) => setDraft((d) => d.withMessage(e.target.value))}
          />
        </div>
        {errors.message ? (
          <FieldError id={`${id}-message-error`}>{errors.message}</FieldError>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-[16px] font-bold">Times that suit you</legend>
        <p id={`${id}-times-hint`} className="text-ink-2 -mt-1 text-[15px]">
          Up to 3, like “Saturday morning” or “Weekdays after 5 pm”.
        </p>
        {draft.times.map((time, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="field flex-1" data-invalid={errors.times ? '' : undefined}>
              <input
                type="text"
                aria-label={`Time ${i + 1}`}
                aria-describedby={`${id}-times-hint${errors.times ? ` ${id}-times-error` : ''}`}
                value={time}
                maxLength={RequestDraft.TIME_MAX}
                onChange={(e) => setDraft((d) => d.withTime(i, e.target.value))}
              />
            </div>
            {draft.times.length > 1 ? (
              <button
                type="button"
                aria-label={`Remove time ${i + 1}`}
                className="hover:bg-sunken flex size-11 items-center justify-center rounded-full"
                onClick={() => setDraft((d) => d.removeTime(i))}
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ))}
        {errors.times ? <FieldError id={`${id}-times-error`}>{errors.times}</FieldError> : null}
        {draft.canAddTime ? (
          <button
            type="button"
            className="btn btn-line self-start"
            onClick={() => setDraft((d) => d.addTime())}
          >
            <Plus className="size-5" aria-hidden="true" />
            Add another time
          </button>
        ) : null}
      </fieldset>

      {problem ? (
        <Notice tone="error">
          {PROBLEM_MESSAGES[problem]}{' '}
          {problem === 'verify_required' ? (
            <Link href={SiteRoutes.verifyStudent} className="font-bold underline">
              Verify now
            </Link>
          ) : problem === 'signed_out' ? (
            <Link href={SiteRoutes.login} className="font-bold underline">
              Sign in
            </Link>
          ) : null}
        </Notice>
      ) : null}

      <SubmitButton pending={pending} pendingLabel="Sending">
        Send request
      </SubmitButton>
      <p className="text-ink-2 text-[15px]">
        You agree the fee with {name}. No money goes through Campus Hand.
      </p>
    </form>
  );
}
