'use client';

import { useId, useState } from 'react';
import { quizCopy as copy } from '../content/quiz-copy';
import {
  QUIZ_REPORT_REASONS,
  type QuizProblem,
  type QuizReportReason,
  type QuizSource,
} from '../models/quiz';

/** "Was this quiz helpful?" and "Report a problem", shown with the score. */
export function QuizFeedback({ quizId, source }: { quizId: string; source: QuizSource }) {
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [rateProblem, setRateProblem] = useState<QuizProblem | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<QuizReportReason>('wrong_answer');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [reported, setReported] = useState<'sent' | QuizProblem | null>(null);
  const noteId = useId();

  const rate = async (value: boolean) => {
    setHelpful(value);
    const result = await source.rate(quizId, value);
    setRateProblem(result.ok ? null : result.problem);
  };

  const send = async () => {
    setSending(true);
    const result = await source.report(quizId, reason, note);
    setSending(false);
    if (result.ok) {
      setReported('sent');
      setReporting(false);
    } else if (result.problem === 'already_reported') {
      setReported('already_reported');
      setReporting(false);
    } else setReported(result.problem);
  };

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={`${noteId}-rate`} className="flex flex-col gap-3">
        <h2 id={`${noteId}-rate`} className="text-[18px] font-bold">
          {copy.rating.question}
        </h2>
        <div className="flex gap-3">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={helpful === value}
              className={helpful === value ? 'btn btn-sun' : 'btn btn-line'}
              onClick={() => void rate(value)}
            >
              {value ? copy.rating.yes : copy.rating.no}
            </button>
          ))}
        </div>
        <p role="status" className="text-ink-2 text-[15.5px]">
          {helpful === null ? '' : rateProblem ? copy.problems[rateProblem] : copy.rating.thanks}
        </p>
      </section>

      {reported === 'sent' || reported === 'already_reported' ? (
        <p role="status" className="text-[16px]">
          {reported === 'sent' ? copy.report.sent : copy.problems.already_reported}
        </p>
      ) : reporting ? (
        <form
          className="panel flex flex-col gap-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[18px] font-bold">{copy.report.title}</legend>
            {QUIZ_REPORT_REASONS.map((r) => (
              <label key={r} className="flex min-h-11 items-center gap-3 text-[16px]">
                <input
                  type="radio"
                  name={`${noteId}-reason`}
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="size-5"
                />
                {copy.report.reasons[r]}
              </label>
            ))}
          </fieldset>
          <label htmlFor={noteId} className="text-[16px] font-bold">
            {copy.report.note}
          </label>
          <textarea
            id={noteId}
            value={note}
            maxLength={500}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            className="bg-surface rounded-[14px] p-3 text-[16px] shadow-[inset_0_0_0_2px_var(--edge)]"
          />
          {reported ? (
            <p role="alert" className="text-[15.5px]">
              {copy.problems[reported]}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn btn-sun" disabled={sending}>
              {sending ? copy.report.sending : copy.report.send}
            </button>
            <button type="button" className="btn btn-line" onClick={() => setReporting(false)}>
              {copy.report.cancel}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="text-ink-2 min-h-11 self-start text-[16px] font-bold underline"
          onClick={() => setReporting(true)}
        >
          {copy.report.open}
        </button>
      )}
    </div>
  );
}
