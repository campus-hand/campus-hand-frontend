import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { QuizById } from '@/features/quiz/components/quiz-by-id';
import { QuizStart } from '@/features/quiz/components/quiz-start';
import { scopeFromQuery } from '@/features/quiz/models/quiz-scope';
import { SiteRoutes } from '@/lib/routes';

export const metadata: Metadata = { title: 'Quiz' };

type Query = Record<string, string | string[] | undefined>;

/**
 * One page for "Quiz me" (/quiz?unit=…) and a saved quiz (/quiz/{id}), so the
 * quiz screens ship in a single chunk instead of one copy per page.
 */
function Quiz({ id, query }: { id: string[] | undefined; query: Query }) {
  if (id && id.length === 1) return <QuizById id={id[0]} />;
  if (id && id.length > 1) notFound();
  const scope = scopeFromQuery(query);
  if (!scope) notFound();
  return (
    <QuizStart
      scope={scope}
      closeHref={SiteRoutes.courseUnit(scope.courseUnitId)}
      closeLabel={scope.courseUnitCode ?? 'the course unit'}
    />
  );
}

export default function QuizPage({ params, searchParams }: PageProps<'/quiz/[[...id]]'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Getting your quiz ready" />}>
      {Promise.all([params, searchParams]).then(([{ id }, query]) => (
        <Quiz id={id} query={query} />
      ))}
    </Suspense>
  );
}
