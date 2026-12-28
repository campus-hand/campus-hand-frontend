'use client';

import { useId, useState } from 'react';
import { APPEAL_STATES, MY_POSTS_PROBLEMS } from '../content/my-posts-copy';
import { APPEAL_MESSAGE, appealMessageOk, type PostAppeal } from '../models/my-post';
import type { MyPostsProblem } from '../models/my-posts-source';

/**
 * Under a rejected or taken-down post: where its appeal stands, or a form to
 * appeal once. Staff answer and their answer is final.
 */
export function PostAppealBlock({
  appeal,
  onAppeal,
}: {
  appeal: PostAppeal;
  /** Sends the appeal; null when it went through, else why not. */
  onAppeal: (message: string) => Promise<MyPostsProblem | null>;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<MyPostsProblem | 'short' | null>(null);
  const [sending, setSending] = useState(false);
  const id = useId();

  const latest = appeal.appeal;
  const state = latest ? (
    <div className="notice flex flex-col items-start gap-1" role="status">
      <p className="font-bold">{APPEAL_STATES[latest.status]}</p>
      {latest.note ? <p>“{latest.note}”</p> : null}
    </div>
  ) : null;

  if (!appeal.canAppeal) return state;

  if (!open) {
    return (
      <>
        {state}
        <button type="button" className="btn btn-line self-start" onClick={() => setOpen(true)}>
          Appeal this decision
        </button>
      </>
    );
  }

  const send = async () => {
    if (!appealMessageOk(message)) {
      setProblem('short');
      return;
    }
    setSending(true);
    const result = await onAppeal(message);
    setSending(false);
    setProblem(result);
  };

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {state}
      <label htmlFor={`${id}-why`} className="font-bold">
        Why is the decision wrong?
      </label>
      <div className="field field-area" data-invalid={problem === 'short' ? '' : undefined}>
        <textarea
          id={`${id}-why`}
          rows={4}
          value={message}
          maxLength={APPEAL_MESSAGE.max}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      <p id={`${id}-hint`} className="text-ink-2 text-[14px]">
        Staff read your post again with your reasons. You can appeal each decision once, and their
        answer is final.
      </p>
      {problem ? (
        <p role="alert" className="notice notice-error">
          {problem === 'short'
            ? `Say why in at least ${APPEAL_MESSAGE.min} characters.`
            : MY_POSTS_PROBLEMS[problem]}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-sun" disabled={sending}>
          {sending ? 'Sending…' : 'Send appeal'}
        </button>
        <button
          type="button"
          className="btn btn-line"
          onClick={() => {
            setOpen(false);
            setProblem(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
