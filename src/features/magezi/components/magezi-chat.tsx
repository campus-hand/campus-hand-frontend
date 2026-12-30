'use client';

import { ArrowUp, FileText, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { RichTextView } from '@/features/reader/components/rich-text-view';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { mageziCopy as copy } from '../content/magezi-copy';
import { createMageziSource } from '../models/create-magezi-source';
import {
  type MageziAnswer,
  MageziAllowance,
  type MageziCitation,
  type MageziScope,
  type MageziSource,
} from '../models/magezi';
import { BstDiagram } from './bst-diagram';
import { TrainingSwitch } from './training-switch';

type Message =
  | { readonly id: number; readonly from: 'you'; readonly text: string }
  | { readonly id: number; readonly from: 'magezi'; readonly answer: MageziAnswer }
  | { readonly id: number; readonly from: 'notice'; readonly text: string };

/** What stands before the question box: nothing (ready), or a step to take first. */
type Gate = 'loading' | 'ready' | 'welcome' | 'confirm_account' | 'signed_out' | 'off' | 'error';

export interface MageziChatProps {
  scope: MageziScope;
  resourceId?: string;
  /** The course unit's id from the catalogue (the API needs it to answer). */
  courseUnitId?: string;
  courseUnitCode?: string;
  /** The page open in the reader (from 1); sent so Magezi reads it first. */
  pageNumber?: number;
  /**
   * Called when a source link is tapped. Return true when it was handled here
   * (e.g. the reader turned to that page of the open file), so the link is not followed.
   */
  onOpenCitation?: (citation: MageziCitation) => boolean;
  /** Questions offered as chips before the first one is asked. */
  suggestions: readonly string[];
  /** The page's numbers, shown until the API answers (and in the preview). */
  allowance: { left: number; perRefill: number; unlimited?: boolean };
  /** Asked straight away (e.g. from the Home "Ask the campus assistant" box). */
  initialQuestion?: string;
  placeholder?: string;
  source?: MageziSource;
  className?: string;
  /** Classes for the scrolling conversation (e.g. padding). */
  bodyClassName?: string;
  /** Classes for the allowance line and question box, which stay in view. */
  footerClassName?: string;
}

const chipClass =
  'min-h-11 rounded-full bg-surface px-4 text-[15.5px] font-bold shadow-[inset_0_0_0_2px_var(--edge)] hover:bg-sunken';

/** Magezi conversation: the 18+ step, questions, answers with drawings and sources, and credits left. */
export function MageziChat({
  scope,
  resourceId,
  courseUnitId,
  courseUnitCode,
  pageNumber,
  onOpenCitation,
  suggestions,
  allowance: pageAllowance,
  initialQuestion,
  placeholder = 'Ask about this page',
  source,
  className,
  bodyClassName,
  footerClassName,
}: MageziChatProps) {
  const [magezi] = useState<MageziSource>(() => source ?? createMageziSource());
  const [allowance, setAllowance] = useState(() => MageziAllowance.fromPage(pageAllowance));
  const [gate, setGate] = useState<Gate>(magezi.mode === 'preview' ? 'ready' : 'loading');
  const [training, setTraining] = useState(true);
  const [round, setRound] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const nextId = useRef(1);
  const asked = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    let live = true;
    void magezi.status().then((result) => {
      if (!live || result === null) return;
      if (!result.ok) {
        setGate(result.problem === 'signed_out' ? 'signed_out' : 'error');
        return;
      }
      const { status } = result;
      setAllowance(status.allowance);
      setTraining(status.trainingConsent);
      if (!status.available) setGate('off');
      else if (!status.confirmedAccount) setGate('confirm_account');
      else if (!status.adultConfirmed) setGate('welcome');
      else setGate('ready');
    });
    return () => {
      live = false;
    };
  }, [magezi, round]);

  const note = useCallback((text: string) => {
    setMessages((m) => [...m, { id: nextId.current++, from: 'notice', text }]);
  }, []);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || pending || gate !== 'ready' || !allowance.canAsk) return;
      setMessages((m) => [...m, { id: nextId.current++, from: 'you', text }]);
      setDraft('');
      setPending(true);
      try {
        const result = await magezi.ask({
          question: text,
          scope,
          resourceId,
          courseUnitId,
          courseUnitCode,
          pageNumber,
        });
        if (result.ok) {
          setMessages((m) => [
            ...m,
            { id: nextId.current++, from: 'magezi', answer: result.answer },
          ]);
          setAllowance((a) => result.allowance ?? a.spend());
          return;
        }
        if (result.allowance) setAllowance(result.allowance);
        if (result.problem === 'signed_out') setGate('signed_out');
        else if (result.problem === 'confirm_account') setGate('confirm_account');
        else if (result.problem === 'confirm_adult') setGate('welcome');
        else if (result.problem === 'off') setGate('off');
        else if (result.problem !== 'out_of_credits' || !result.allowance) {
          note(copy.problems[result.problem]);
        }
      } finally {
        setPending(false);
      }
    },
    [
      allowance,
      courseUnitCode,
      courseUnitId,
      gate,
      magezi,
      note,
      pageNumber,
      pending,
      resourceId,
      scope,
    ],
  );

  useEffect(() => {
    if (initialQuestion && !asked.current && gate === 'ready') {
      asked.current = true;
      void ask(initialQuestion);
    }
  }, [ask, gate, initialQuestion]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages, pending, gate]);

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
  }

  const lastAnswer = [...messages].reverse().find((m) => m.from !== 'you');
  const lastQuestion = [...messages].reverse().find((m) => m.from === 'you');
  // "Quiz me on this" on the API: a quiz on the course unit (and the open page) about the last question.
  const quizOnThis =
    courseUnitId && scope !== 'campus' && lastQuestion?.from === 'you'
      ? SiteRoutes.quizStart({
          courseUnitId,
          courseUnitCode,
          ...(scope === 'page' ? { resourceId, pageNumber } : {}),
          about: lastQuestion.text,
        })
      : null;
  const canType = gate === 'ready' && allowance.canAsk;

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div
        role="log"
        aria-label="Conversation with Magezi"
        className={cn('flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto', bodyClassName)}
      >
        {gate !== 'ready' ? (
          <GateView
            gate={gate}
            returnTo={pathname ?? SiteRoutes.ask}
            training={training}
            magezi={magezi}
            onTraining={setTraining}
            onReady={() => setGate('ready')}
            onRetry={() => {
              setGate('loading');
              setRound((r) => r + 1);
            }}
          />
        ) : null}

        {gate === 'ready' && messages.length === 0 && !pending ? (
          <div className="flex flex-wrap gap-2.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className={chipClass}
                onClick={() => void ask(s)}
                disabled={!allowance.canAsk}
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}

        {messages.map((message) =>
          message.from === 'you' ? (
            <p
              key={message.id}
              className="bg-inverse text-on-inverse max-w-[85%] self-end rounded-[18px] px-4 py-2.5 text-[16px] font-semibold"
            >
              <span className="sr-only">You asked: </span>
              {message.text}
            </p>
          ) : message.from === 'notice' ? (
            <p key={message.id} className="notice notice-error" role="alert">
              {message.text}
            </p>
          ) : (
            <AnswerView key={message.id} answer={message.answer} onOpen={onOpenCitation} />
          ),
        )}

        {pending ? (
          <p className="text-mute text-[15px]" role="status">
            Magezi is thinking…
          </p>
        ) : null}

        {lastAnswer && lastAnswer.from === 'magezi' && !pending && gate === 'ready' ? (
          <div className="flex flex-wrap gap-2.5">
            {lastAnswer.answer.followUps.map((f) =>
              f === 'Quiz me on this' && lastAnswer.answer.quizTopicId ? (
                <Link
                  key={f}
                  href={SiteRoutes.quiz(lastAnswer.answer.quizTopicId)}
                  className={cn(chipClass, 'inline-flex items-center')}
                >
                  {f}
                </Link>
              ) : (
                <button
                  key={f}
                  type="button"
                  className={chipClass}
                  onClick={() => void ask(f)}
                  disabled={!allowance.canAsk}
                >
                  {f}
                </button>
              ),
            )}
            {quizOnThis &&
            !lastAnswer.answer.quizTopicId &&
            !lastAnswer.answer.followUps.includes('Quiz me on this') ? (
              <Link href={quizOnThis} className={cn(chipClass, 'inline-flex items-center')}>
                Quiz me on this
              </Link>
            ) : null}
          </div>
        ) : null}

        {gate === 'ready' && !allowance.canAsk ? <UsedUp allowance={allowance} /> : null}
        <div ref={endRef} />
      </div>

      <div className={cn('border-rule flex flex-col gap-3 border-t pt-4', footerClassName)}>
        <div className="flex items-center justify-between gap-3 text-[14.5px]">
          <span className="text-ink-2">
            {allowance.label}
            {!allowance.canAsk && allowance.refillNote ? `. ${allowance.refillNote}` : null}
          </span>
          {!allowance.onPro ? (
            <Link href={SiteRoutes.pro} className="text-link font-bold">
              Get more credits
            </Link>
          ) : null}
        </div>
        <form
          onSubmit={submit}
          className="bg-surface flex items-center gap-2 rounded-[18px] p-1.5 pl-4 shadow-[inset_0_0_0_2px_var(--edge)]"
        >
          <label htmlFor={`magezi-q-${scope}`} className="sr-only">
            Your question for Magezi
          </label>
          <input
            id={`magezi-q-${scope}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            maxLength={1000}
            disabled={!canType}
            className="placeholder:text-mute min-h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!canType || pending || draft.trim() === ''}
            className="bg-cobalt text-on-cobalt flex size-11 flex-none items-center justify-center rounded-[13px] disabled:opacity-50"
          >
            <ArrowUp className="size-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}

function UsedUp({ allowance }: { allowance: MageziAllowance }) {
  return (
    <div className="sign bg-paper-tag-bg text-paper-tag-fg flex flex-col gap-2 p-4" role="status">
      <p className="text-[16px] font-bold">
        {allowance.onPro ? copy.usedUp.proTitle : copy.usedUp.freeTitle(allowance.free.perRefill)}
      </p>
      <p className="text-[15px]">
        {allowance.onPro ? copy.usedUp.proBody : copy.usedUp.freeBody}
        {allowance.refillNote ? ` ${allowance.refillNote}.` : null}
      </p>
      {!allowance.onPro ? (
        <Link href={SiteRoutes.pro} className="btn btn-sun mt-1 self-start">
          {copy.usedUp.getPro}
        </Link>
      ) : null}
    </div>
  );
}

/** The step before asking: log in, confirm the account, or the 18+ and training step. */
function GateView({
  gate,
  returnTo,
  training,
  magezi,
  onTraining,
  onReady,
  onRetry,
}: {
  gate: Exclude<Gate, 'ready'>;
  returnTo: string;
  training: boolean;
  magezi: MageziSource;
  onTraining: (value: boolean) => void;
  onReady: () => void;
  onRetry: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function start() {
    setSaving(true);
    setFailed(null);
    // The switch starts on; only a change needs saving (and logging) first.
    const consent = training ? { ok: true as const } : await magezi.setTrainingConsent(false);
    const adult = consent.ok ? await magezi.confirmAdult() : consent;
    setSaving(false);
    if (adult.ok) onReady();
    else setFailed(copy.problems[adult.problem]);
  }

  if (gate === 'loading') {
    return (
      <p className="text-mute text-[15px]" role="status">
        {copy.gates.loading}
      </p>
    );
  }
  if (gate === 'welcome') {
    return (
      <section aria-labelledby="magezi-welcome-h" className="panel flex flex-col gap-4 p-5">
        <h3 id="magezi-welcome-h" className="text-[19px] font-bold">
          {copy.welcome.title}
        </h3>
        <p className="text-[16px]">{copy.welcome.body}</p>
        <p className="text-[16px] font-semibold">{copy.welcome.adult}</p>
        <TrainingSwitch checked={training} disabled={saving} onChange={onTraining} />
        {failed ? (
          <p className="notice notice-error" role="alert">
            {failed}
          </p>
        ) : null}
        <button
          type="button"
          className="btn btn-sun self-start"
          onClick={() => void start()}
          disabled={saving}
        >
          {saving ? copy.welcome.saving : copy.welcome.confirm}
        </button>
      </section>
    );
  }

  const panel = 'panel flex flex-col items-start gap-3 p-5 text-[16px]';
  if (gate === 'signed_out') {
    return (
      <div className={panel}>
        <p>{copy.gates.signedOut}</p>
        <Link href={ReturnTo.append(SiteRoutes.login, returnTo)} className="btn btn-sun">
          {copy.gates.login}
        </Link>
      </div>
    );
  }
  if (gate === 'confirm_account') {
    return (
      <div className={panel}>
        <p>{copy.gates.confirmAccount}</p>
        <Link href={SiteRoutes.verifyEmail} className="btn btn-sun">
          {copy.gates.confirm}
        </Link>
      </div>
    );
  }
  if (gate === 'off') {
    return (
      <div className={panel} role="status">
        <p>{copy.gates.off}</p>
      </div>
    );
  }
  return (
    <div className={panel} role="alert">
      <p>{copy.gates.error}</p>
      <button type="button" className="btn" onClick={onRetry}>
        {copy.gates.retry}
      </button>
    </div>
  );
}

function AnswerView({
  answer,
  onOpen,
}: {
  answer: MageziAnswer;
  onOpen?: (citation: MageziCitation) => boolean;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-[17px] leading-relaxed">
        <span className="sr-only">Magezi: </span>
        <RichTextView text={answer.text} />
      </p>
      {answer.diagram ? (
        <figure className="panel grid items-center gap-4 p-4 sm:grid-cols-[minmax(0,220px)_1fr]">
          <BstDiagram />
          {answer.diagramNote ? (
            <figcaption className="text-ink-2 text-[15.5px] leading-relaxed">
              <RichTextView text={answer.diagramNote} />
            </figcaption>
          ) : null}
        </figure>
      ) : null}
      {answer.citations && answer.citations.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label={copy.answer.sources}>
          {answer.citations.map((c) => (
            <li key={`${c.resourceId ?? c.title}:${c.page ?? ''}`}>
              <CitationView citation={c} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      ) : null}
      {answer.notFromNotes ? (
        <p className="text-ink-2 flex items-start gap-2 text-[15px] font-semibold">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {copy.answer.notFromNotes}
        </p>
      ) : null}
    </div>
  );
}

/** "From Lecture 4, page 7": a link to that page when the file is known. */
function CitationView({
  citation,
  onOpen,
}: {
  citation: MageziCitation;
  onOpen?: (citation: MageziCitation) => boolean;
}) {
  const label = copy.answer.from(citation.title, citation.page);
  const icon = <FileText className="size-4 shrink-0" aria-hidden="true" />;
  if (!citation.resourceId) {
    return (
      <p className="text-ink-2 flex items-center gap-2 text-[15px] font-semibold">
        {icon}
        {label}
      </p>
    );
  }
  return (
    <Link
      href={SiteRoutes.reader(citation.resourceId, citation.page)}
      onClick={(event) => {
        if (onOpen?.(citation)) event.preventDefault();
      }}
      className="text-link inline-flex min-h-11 items-center gap-2 text-[15px] font-bold underline"
    >
      {icon}
      {label}
    </Link>
  );
}
