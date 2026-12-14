'use client';

import { type FormEvent, useId, useRef, useState } from 'react';
import { AppealDraft, type AppealResult, type MyUpload, type UploadSource } from '../models/upload';
import { FieldError } from './form-bits';

/* TODO(content): appeal wording. */
const PROBLEM: Record<Exclude<AppealResult, { ok: true }>['problem'], string> = {
  already: 'You already appealed this decision.',
  closed: 'This decision can’t be appealed any more.',
  not_found: 'We could not find this upload. Reload the page.',
  signed_out: 'Log in again, then send your appeal.',
  network: 'We could not reach Campus Hand. Check your connection and try again.',
};

/**
 * "Appeal this decision" under a rejected or removed upload: once per decision,
 * within 30 days. Someone other than the first reviewer answers, and that's final.
 */
export function AppealForm({
  upload,
  source,
  onSent,
}: {
  upload: MyUpload;
  source: Pick<UploadSource, 'appeal'>;
  onSent: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const draft = new AppealDraft(text);
    if (draft.problem) {
      setError(draft.problem);
      field.current?.focus();
      return;
    }
    setBusy(true);
    const result = await source.appeal(upload.id, draft.message);
    setBusy(false);
    if (result.ok) onSent();
    else {
      setError(PROBLEM[result.problem]);
      field.current?.focus();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-line self-start"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => field.current?.focus());
        }}
      >
        Appeal this decision <span className="sr-only">on {upload.title}</span>
      </button>
    );
  }

  const fieldId = `${id}-message`;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2.5 pt-1">
      <label htmlFor={fieldId} className="text-[16px] font-bold">
        Why should we look again?
      </label>
      <p id={`${id}-hint`} className="text-ink-2 text-[14.5px]">
        You can appeal once, within 30 days. Someone else on the team reads it, and their answer is
        final.
      </p>
      <div className="field field-area" data-invalid={error ? '' : undefined}>
        <textarea
          ref={field}
          id={fieldId}
          value={text}
          maxLength={AppealDraft.MAX}
          onChange={(e) => setText(e.target.value)}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
          aria-invalid={error ? true : undefined}
        />
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-cobalt" disabled={busy} aria-busy={busy}>
          {busy ? 'Sending…' : 'Send appeal'}
        </button>
        <button
          type="button"
          className="btn btn-line"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
