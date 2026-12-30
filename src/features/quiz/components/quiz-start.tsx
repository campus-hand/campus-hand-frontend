'use client';

import { Upload } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { SiteRoutes } from '@/lib/routes';
import { quizCopy as copy } from '../content/quiz-copy';
import { createQuizSource } from '../models/create-quiz-source';
import type {
  QuizChoice,
  QuizDefinition,
  QuizProblem,
  QuizScope,
  QuizSource,
} from '../models/quiz';
import { QuizProblemPanel } from './quiz-problem';
import { QuizRun } from './quiz-run';

type Step =
  | { kind: 'loading' }
  | { kind: 'choose'; choice: QuizChoice }
  | { kind: 'writing'; choice: QuizChoice }
  | { kind: 'problem'; problem: QuizProblem; choice: QuizChoice | null }
  | { kind: 'quiz'; definition: QuizDefinition };

const optionClass =
  'flex min-h-[76px] w-full items-center justify-between gap-4 rounded-[22px] bg-surface px-5 py-4 text-left shadow-[inset_0_0_0_2px_var(--edge),3px_3px_0_var(--drop)] hover:bg-sunken disabled:opacity-60';

function Cost({ children }: { children: string }) {
  return <span className="chip flex-none text-[15px] font-extrabold">{children}</span>;
}

/**
 * "Quiz me": a free practice quiz when one is saved for the topic, or new
 * questions for 1 credit; when no notes match, a quiz from general knowledge or upload.
 */
export function QuizStart({
  scope: givenScope,
  closeHref,
  closeLabel,
  source: given,
}: {
  scope: QuizScope;
  closeHref: string;
  closeLabel: string;
  source?: QuizSource;
}) {
  const source = useMemo(() => given ?? createQuizSource(), [given]);
  // The same scope by value, so a new object each render doesn't load again.
  const scopeKey = JSON.stringify(givenScope);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value
  const scope = useMemo(() => givenScope, [scopeKey]);
  const pathname = usePathname();
  const search = useSearchParams();
  const here = `${pathname ?? '/quiz'}${search?.toString() ? `?${search.toString()}` : ''}`;
  const [step, setStep] = useState<Step>({ kind: 'loading' });

  const load = useCallback(async () => {
    setStep({ kind: 'loading' });
    const result = await source.choice(scope);
    setStep(
      result.ok
        ? { kind: 'choose', choice: result.value }
        : { kind: 'problem', problem: result.problem, choice: null },
    );
  }, [source, scope]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once on open
    void load();
  }, [load]);

  const show = (definition: QuizDefinition) => {
    // Its own address from now on, so a reload doesn't write (and charge for) new questions.
    window.history.replaceState(null, '', SiteRoutes.quiz(definition.id));
    setStep({ kind: 'quiz', definition });
  };

  const practise = async (choice: QuizChoice, id: string) => {
    setStep({ kind: 'writing', choice });
    const result = await source.get(id);
    if (result.ok) show(result.value);
    else setStep({ kind: 'problem', problem: result.problem, choice });
  };

  const write = async (choice: QuizChoice, general: boolean) => {
    setStep({ kind: 'writing', choice });
    const result = await source.create(scope, { general });
    if (result.ok) show(result.value);
    else if (result.problem === 'no_notes') {
      setStep({ kind: 'choose', choice: { ...choice, notesMatch: false } });
    } else setStep({ kind: 'problem', problem: result.problem, choice });
  };

  if (step.kind === 'quiz') {
    return (
      <QuizRun
        definition={step.definition}
        source={source}
        closeHref={closeHref}
        closeLabel={closeLabel}
      />
    );
  }
  if (step.kind === 'loading') return <ScreenLoading label={copy.start.loading} />;

  const choice = step.choice;
  const busy = step.kind === 'writing';
  const on = scope.courseUnitCode ? `this ${scope.courseUnitCode} topic` : 'this topic';

  return (
    <div className="mx-auto flex min-h-dvh max-w-[720px] flex-col gap-6 px-5 py-8">
      <Link href={closeHref} className="text-ink-2 self-start text-[16px] font-bold underline">
        Back to {closeLabel}
      </Link>

      {choice && !choice.notesMatch && !choice.practice ? (
        <section aria-labelledby="quiz-no-notes" className="flex flex-col gap-5">
          <h1 id="quiz-no-notes" className="display text-[clamp(40px,8vw,64px)] leading-[0.98]">
            {copy.noNotes.title}
          </h1>
          <p className="text-ink-2 text-[18px]">{copy.noNotes.body}</p>
          <button
            type="button"
            className={optionClass}
            disabled={busy}
            onClick={() => void write(choice, true)}
          >
            <span className="flex flex-col gap-1">
              <span className="text-[20px] font-bold">{copy.noNotes.general}</span>
              <span className="text-ink-2 text-[15.5px]">{copy.notFromNotes}</span>
            </span>
            <Cost>{copy.noNotes.generalCost}</Cost>
          </button>
          <Link href={SiteRoutes.upload} className="btn btn-line self-start">
            <Upload className="size-5" aria-hidden="true" />
            {copy.noNotes.upload}
          </Link>
        </section>
      ) : choice ? (
        <section aria-labelledby="quiz-choice" className="flex flex-col gap-5">
          <h1 id="quiz-choice" className="display text-[clamp(40px,8vw,64px)] leading-[0.98]">
            {copy.start.title(on)}
          </h1>
          {choice.practice ? (
            <button
              type="button"
              className={optionClass}
              disabled={busy}
              onClick={() => void practise(choice, choice.practice!.id)}
            >
              <span className="flex flex-col gap-1">
                <span className="text-[20px] font-bold">{copy.start.practice}</span>
                <span className="text-ink-2 text-[15.5px]">
                  {choice.practice.fromNotes ? copy.start.practiceBody : copy.notFromNotes}
                </span>
              </span>
              <Cost>{copy.start.practiceCost}</Cost>
            </button>
          ) : null}
          <button
            type="button"
            className={optionClass}
            disabled={busy}
            onClick={() => void write(choice, !choice.notesMatch)}
          >
            <span className="flex flex-col gap-1">
              <span className="text-[20px] font-bold">
                {choice.notesMatch ? copy.start.fresh : copy.noNotes.general}
              </span>
              <span className="text-ink-2 text-[15.5px]">
                {choice.notesMatch ? copy.start.freshBody : copy.notFromNotes}
              </span>
            </span>
            <Cost>{copy.start.freshCost}</Cost>
          </button>
          {!choice.notesMatch ? (
            <Link href={SiteRoutes.upload} className="btn btn-line self-start">
              <Upload className="size-5" aria-hidden="true" />
              {copy.noNotes.upload}
            </Link>
          ) : null}
        </section>
      ) : null}

      {busy ? (
        <p role="status" className="text-mute text-[16px]">
          {copy.start.writing}
        </p>
      ) : null}
      {step.kind === 'problem' ? (
        <QuizProblemPanel
          problem={step.problem}
          returnTo={here}
          onRetry={() => (choice ? setStep({ kind: 'choose', choice }) : void load())}
        />
      ) : null}
    </div>
  );
}
