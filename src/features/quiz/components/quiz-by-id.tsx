'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { SiteRoutes } from '@/lib/routes';
import { quizCopy as copy } from '../content/quiz-copy';
import { createQuizSource } from '../models/create-quiz-source';
import type { QuizDefinition, QuizProblem, QuizSource } from '../models/quiz';
import { QuizProblemPanel } from './quiz-problem';
import { QuizRun } from './quiz-run';

/** A saved quiz by its id (loaded in the browser, where the API's session cookie is). */
export function QuizById({ id, source: given }: { id: string; source?: QuizSource }) {
  const source = useMemo(() => given ?? createQuizSource(), [given]);
  const [state, setState] = useState<
    | { kind: 'loading' }
    | { kind: 'ready'; quiz: QuizDefinition }
    | { kind: 'problem'; problem: QuizProblem }
  >({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    const result = await source.get(id);
    setState(
      result.ok
        ? { kind: 'ready', quiz: result.value }
        : { kind: 'problem', problem: result.problem },
    );
  }, [source, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once on open
    void load();
  }, [load]);

  if (state.kind === 'loading') return <ScreenLoading label={copy.start.loading} />;
  if (state.kind === 'problem') {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[720px] flex-col justify-center gap-4 px-5">
        <h1 className="display text-[clamp(36px,7vw,56px)]">Quiz</h1>
        <QuizProblemPanel
          problem={state.problem}
          returnTo={SiteRoutes.quiz(id)}
          onRetry={() => void load()}
        />
      </div>
    );
  }
  const { quiz } = state;
  const back = quiz.courseUnitId
    ? {
        href: SiteRoutes.courseUnit(quiz.courseUnitId),
        label: quiz.courseUnitCode || 'the course unit',
      }
    : { href: SiteRoutes.appHome, label: 'Home' };
  return (
    <QuizRun definition={quiz} source={source} closeHref={back.href} closeLabel={back.label} />
  );
}
