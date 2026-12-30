import Link from 'next/link';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { quizCopy as copy } from '../content/quiz-copy';
import type { QuizProblem } from '../models/quiz';

/** Why a quiz can't be shown or written, with the step that fixes it. */
export function QuizProblemPanel({
  problem,
  returnTo,
  onRetry,
}: {
  problem: QuizProblem;
  /** Where to come back to after logging in. */
  returnTo: string;
  onRetry?: () => void;
}) {
  const action =
    problem === 'signed_out' ? (
      <Link href={ReturnTo.append(SiteRoutes.login, returnTo)} className="btn btn-sun">
        {copy.login}
      </Link>
    ) : problem === 'confirm_account' ? (
      <Link href={SiteRoutes.verifyEmail} className="btn btn-sun">
        {copy.confirm}
      </Link>
    ) : problem === 'confirm_adult' ? (
      <Link href={SiteRoutes.ask} className="btn btn-sun">
        {copy.openMagezi}
      </Link>
    ) : problem === 'out_of_credits' ? (
      <Link href={SiteRoutes.pro} className="btn btn-sun">
        {copy.getPro}
      </Link>
    ) : onRetry &&
      (problem === 'network' || problem === 'unavailable' || problem === 'too_many') ? (
      <button type="button" className="btn btn-sun" onClick={onRetry}>
        {copy.retry}
      </button>
    ) : null;
  return (
    <div role="alert" className="panel flex flex-col items-start gap-3 p-5 text-[17px]">
      <p>{copy.problems[problem]}</p>
      {action}
    </div>
  );
}
