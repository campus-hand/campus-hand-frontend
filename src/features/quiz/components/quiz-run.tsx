'use client';

import Link from 'next/link';
import { useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import { quizCopy as copy } from '../content/quiz-copy';
import type { QuizDefinition, QuizSource } from '../models/quiz';
import { QuizFeedback } from './quiz-feedback';
import { QuizScreen } from './quiz-screen';

/** A quiz to take: saves each finished run, then asks how it was and shows its sources. */
export function QuizRun({
  definition,
  source,
  closeHref,
  closeLabel,
}: {
  definition: QuizDefinition;
  source: QuizSource;
  closeHref: string;
  closeLabel: string;
}) {
  const [notSaved, setNotSaved] = useState(false);

  const finish = async (answers: readonly number[]) => {
    const result = await source.submit(definition.id, answers);
    setNotSaved(!result.ok);
  };

  return (
    <QuizScreen
      definition={definition}
      closeHref={closeHref}
      closeLabel={closeLabel}
      onFinish={(answers) => void finish(answers)}
      afterScore={
        <>
          {notSaved ? (
            <p role="alert" className="text-ink-2 text-[15.5px]">
              {copy.notSaved}
            </p>
          ) : null}
          {definition.citations.length > 0 ? (
            <section aria-labelledby="quiz-sources" className="flex flex-col gap-2">
              <h2 id="quiz-sources" className="text-[18px] font-bold">
                {copy.sources}
              </h2>
              <ul className="flex flex-col gap-1.5">
                {definition.citations.map((c) => (
                  <li key={`${c.resourceId ?? c.title}:${c.page ?? ''}`}>
                    {c.resourceId ? (
                      <Link
                        href={SiteRoutes.reader(c.resourceId, c.page)}
                        className="text-[16px] font-semibold underline"
                      >
                        {copy.from(c.title, c.page)}
                      </Link>
                    ) : (
                      <span className="text-[16px]">{copy.from(c.title, c.page)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <QuizFeedback quizId={definition.id} source={source} />
        </>
      }
    />
  );
}
