'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useId, useState } from 'react';
import { Notice, SubmitButton } from '@/features/auth/components/auth-ui';
import { TextField } from '@/features/auth/components/fields';
import { SiteRoutes } from '@/lib/routes';
import { createTutorSource } from '../models/create-tutor-source';
import { ApplicationDraft, EVIDENCE, MAX_APPLICATION_UNITS } from '../models/drafts';
import {
  type ApplyUnit,
  PROBLEM_MESSAGES,
  type TutoringProblem,
  type TutorSource,
} from '../models/tutoring';
import type { TutorKind } from '../models/tutors';

const KINDS: { value: TutorKind; label: string; hint: string }[] = [
  {
    value: 'student',
    label: 'I study here, Year 2 or later',
    hint: 'Tutor course units you passed. Send your results slip.',
  },
  {
    value: 'external',
    label: 'I finished my studies',
    hint: 'Graduates and teachers. Send your national ID and your degree or diploma.',
  },
];

/** Apply to tutor: who you are, the course units, and the documents staff check. */
export function ApplyScreen({
  units,
  source: sourceProp,
}: {
  /** The course units of the viewer's programme, earlier years first. */
  units: readonly ApplyUnit[];
  source?: TutorSource;
}) {
  const id = useId();
  const [source] = useState<TutorSource>(() => sourceProp ?? createTutorSource());
  const [draft, setDraft] = useState(() => ApplicationDraft.start('student'));
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<TutoringProblem | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    const first = draft.problem();
    setError(first);
    if (first) return;
    setPending(true);
    setProblem(null);
    const result = await source.apply(draft.input());
    setPending(false);
    if (result.ok) setDone(true);
    else setProblem(result.problem);
  }

  const years = [...new Set(units.map((u) => u.yearOfStudy))].sort((a, b) => a - b);

  return (
    <div className="mx-auto max-w-[720px] px-5 pt-4 pb-12">
      <Link
        href={SiteRoutes.tutors}
        aria-label="Back to tutors"
        className="hover:bg-sunken -ml-2 flex size-11 items-center justify-center rounded-full"
      >
        <ArrowLeft className="size-6" aria-hidden="true" />
      </Link>
      <h1 className="display mt-4 text-[clamp(44px,9vw,64px)]">Apply to tutor</h1>
      <p className="text-ink-2 mt-1 text-[17px]">
        Our team checks your documents, usually within 3 days. You agree fees with your students; no
        money goes through Campus Hand.
      </p>

      {done ? (
        <div role="status" className="panel mt-8 flex flex-col gap-3 p-6">
          <h2 className="display text-[32px]">Application sent</h2>
          <p>
            We tell you when it is checked. Then add your WhatsApp or phone number and the times you
            are usually free on My tutoring.
          </p>
          <Link href={SiteRoutes.myTutoring} className="btn btn-ink self-start">
            Go to My tutoring
          </Link>
        </div>
      ) : (
        <form className="mt-8 flex flex-col gap-7" noValidate onSubmit={(e) => void send(e)}>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-[18px] font-bold">Who are you?</legend>
            {KINDS.map((k) => (
              <label key={k.value} className="panel flex cursor-pointer items-start gap-3 p-4">
                <input
                  type="radio"
                  name={`${id}-kind`}
                  className="mt-1 size-5"
                  checked={draft.kind === k.value}
                  onChange={() => setDraft((d) => d.withKind(k.value))}
                />
                <span>
                  <strong>{k.label}</strong>
                  <span className="text-ink-2 block text-[15px]">{k.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {draft.kind === 'external' ? (
            <TextField
              id={`${id}-headline`}
              label="What you studied, and where"
              placeholder="BSc Computer Science, Makerere"
              value={draft.headline}
              maxLength={120}
              onChange={(e) => setDraft((d) => d.withHeadline(e.target.value))}
            />
          ) : null}

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-[18px] font-bold">Course units to tutor</legend>
            <p className="text-ink-2 -mt-1 text-[15px]">
              Up to {MAX_APPLICATION_UNITS}.
              {draft.kind === 'student' ? ' Give the grade on your results slip for each.' : ''}
            </p>
            {units.length === 0 ? (
              <Notice>
                We could not load your programme’s course units.{' '}
                <Link href={SiteRoutes.place} className="font-bold underline">
                  Check your university and programme
                </Link>
              </Notice>
            ) : null}
            {years.map((year) => (
              <div key={year} className="flex flex-col gap-1">
                <h2 className="text-ink-2 text-[15px] font-bold uppercase">Year {year}</h2>
                <ul className="flex flex-col">
                  {units
                    .filter((u) => u.yearOfStudy === year)
                    .map((u) => {
                      const chosen = draft.units.has(u.id);
                      return (
                        <li
                          key={u.id}
                          className="border-rule flex flex-wrap items-center justify-between gap-3 border-b py-2"
                        >
                          <label className="flex min-h-11 items-center gap-3">
                            <input
                              type="checkbox"
                              className="size-5"
                              checked={chosen}
                              onChange={() => setDraft((d) => d.toggleUnit(u.id))}
                            />
                            <span>
                              <strong>{u.code}</strong> {u.title}
                            </span>
                          </label>
                          {chosen && draft.kind === 'student' ? (
                            <div className="field w-28">
                              <input
                                type="text"
                                aria-label={`Your grade in ${u.code}`}
                                placeholder="Grade"
                                maxLength={10}
                                value={draft.units.get(u.id) ?? ''}
                                onChange={(e) => setDraft((d) => d.withGrade(u.id, e.target.value))}
                              />
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-[18px] font-bold">Documents</legend>
            <p className="text-ink-2 -mt-2 text-[15px]">
              A clear photo (JPG or PNG) or a PDF, up to 10 MB each. Only our staff see them, and
              they are deleted soon after the check.
            </p>
            {EVIDENCE[draft.kind].map(({ kind, label }) => (
              <div key={kind} className="flex flex-col gap-2">
                <label htmlFor={`${id}-${kind}`} className="font-bold">
                  {label}
                </label>
                <input
                  id={`${id}-${kind}`}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  className="min-h-11"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setDraft((d) => d.withFile(kind, file));
                  }}
                />
              </div>
            ))}
          </fieldset>

          {error ? <Notice tone="error">{error}</Notice> : null}
          {problem ? (
            <Notice tone="error">
              {PROBLEM_MESSAGES[problem]}{' '}
              {problem === 'verify_required' ? (
                <Link href={SiteRoutes.verifyStudent} className="font-bold underline">
                  Verify now
                </Link>
              ) : null}
            </Notice>
          ) : null}
          <SubmitButton pending={pending} pendingLabel="Sending your documents">
            Send application
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
