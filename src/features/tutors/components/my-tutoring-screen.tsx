'use client';

import { MessageCircle, Phone, Star } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Notice } from '@/features/auth/components/auth-ui';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { createTutorSource } from '../models/create-tutor-source';
import { RequestCard as Card } from '../models/request-card';
import {
  DECLINE_REASONS,
  PROBLEM_MESSAGES,
  type MyTutoring,
  type ReceivedRequest,
  type SentRequest,
  type TutoringProblem,
  type TutorSource,
} from '../models/tutoring';
import { LoadFailed, useLoaded } from './tutor-bits';
import { TutorProfileForm } from './tutor-profile-form';

/** My tutoring: requests you sent, requests to you (tutors), your profile and application. */
export function MyTutoringScreen({
  source: sourceProp,
  nowMs,
}: {
  source?: TutorSource;
  nowMs: number;
}) {
  const [source] = useState<TutorSource>(() => sourceProp ?? createTutorSource());
  const [round, setRound] = useState(0);
  const [sent, setSent] = useLoaded(() => source.sent(), round);
  const [mine, setMine] = useLoaded(() => source.mine(), round);
  const retry = () => setRound((r) => r + 1);

  return (
    <div className="mx-auto flex max-w-[880px] flex-col gap-10 px-5 pt-6 pb-12 sm:px-8 lg:pt-10">
      <header>
        <h1 className="display text-[clamp(48px,7vw,76px)]">My tutoring</h1>
        <p className="text-ink-2 mt-1 text-[17px]">
          When a tutor accepts, their WhatsApp or phone number shows here. Agree the time and the
          fee with them.
        </p>
      </header>

      <section aria-labelledby="sent-h" className="flex flex-col gap-4">
        <h2 id="sent-h" className="display text-[36px]">
          Requests you sent
        </h2>
        {sent.kind === 'loading' ? (
          <p role="status" className="text-ink-2">
            Loading your requests
          </p>
        ) : sent.kind === 'failed' ? (
          <LoadFailed problem={sent.problem} onRetry={retry} />
        ) : sent.value.length === 0 ? (
          <p className="text-ink-2">
            None yet.{' '}
            <Link href={SiteRoutes.tutors} className="text-link font-bold underline">
              Find a tutor
            </Link>
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {sent.value.map((request) => (
              <SentCard
                key={request.id}
                request={request}
                nowMs={nowMs}
                source={source}
                onChange={(next) => setSent(sent.value.map((r) => (r.id === next.id ? next : r)))}
              />
            ))}
          </ul>
        )}
      </section>

      {mine.kind === 'ready' ? (
        <TutorSide
          mine={mine.value}
          source={source}
          nowMs={nowMs}
          onProfile={(profile) => setMine({ ...mine.value, profile })}
        />
      ) : mine.kind === 'failed' && mine.problem !== 'signed_out' ? (
        <LoadFailed problem={mine.problem} onRetry={retry} />
      ) : null}
    </div>
  );
}

function StatusPill({ request, nowMs }: { request: SentRequest | ReceivedRequest; nowMs: number }) {
  const card = new Card(request, nowMs);
  return (
    <span
      className={cn(
        'tag h-auto min-h-8 px-2.5 text-[14.5px] font-bold',
        card.tone === 'good' && 'bg-daily-bg text-daily-fg',
        card.tone === 'waiting' && 'bg-note-bg text-note-fg',
        card.tone === 'closed' && 'bg-sunken text-ink-2',
      )}
    >
      {card.statusLabel}
    </span>
  );
}

function SentCard({
  request,
  nowMs,
  source,
  onChange,
}: {
  request: SentRequest;
  nowMs: number;
  source: TutorSource;
  onChange: (request: SentRequest) => void;
}) {
  const card = new Card(request, nowMs);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<TutoringProblem | null>(null);

  async function cancel() {
    setPending(true);
    const result = await source.cancel(request.id);
    setPending(false);
    if (result.ok) onChange(result.value);
    else setProblem(result.problem);
  }

  return (
    <li className="panel flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[19px] font-bold">
          {request.tutor.name}, {request.unit.code}
        </h3>
        <StatusPill request={request} nowMs={nowMs} />
      </div>
      <p className="text-ink-2">{card.detail}</p>
      <p className="text-ink-2 text-[15px]">You asked for: {request.preferredTimes.join(', ')}</p>
      {request.contact ? <Contact contact={request.contact} name={request.tutor.name} /> : null}
      {card.status === 'expired' || card.status === 'declined' ? (
        <Link href={SiteRoutes.tutors} className="text-link self-start font-bold underline">
          Try another tutor
        </Link>
      ) : null}
      {card.status === 'open' ? (
        <button
          type="button"
          className="btn btn-line self-start"
          disabled={pending}
          onClick={() => void cancel()}
        >
          Cancel request
        </button>
      ) : null}
      {request.rating ? (
        <p className="flex items-center gap-1.5 font-bold">
          <Star className="fill-sun text-paper-tag-fg size-5" aria-hidden="true" />
          You rated {request.rating.stars} of 5
        </p>
      ) : request.canRate ? (
        <RatingForm request={request} source={source} onRated={onChange} />
      ) : null}
      {problem ? <Notice tone="error">{PROBLEM_MESSAGES[problem]}</Notice> : null}
    </li>
  );
}

/** WhatsApp opens a chat; the phone number calls. Uganda numbers come as +2567... */
function Contact({
  contact,
  name,
}: {
  contact: NonNullable<SentRequest['contact']>;
  name: string;
}) {
  return (
    <div className="bg-sunken flex flex-wrap gap-3 rounded-[18px] p-4">
      {contact.whatsapp ? (
        <a
          href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`}
          className="btn btn-cobalt"
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          WhatsApp {name}
        </a>
      ) : null}
      {contact.phone ? (
        <a href={`tel:${contact.phone}`} className="btn btn-line">
          <Phone className="size-5" aria-hidden="true" />
          Call {contact.phone}
        </a>
      ) : null}
    </div>
  );
}

function RatingForm({
  request,
  source,
  onRated,
}: {
  request: SentRequest;
  source: TutorSource;
  onRated: (request: SentRequest) => void;
}) {
  const id = useId();
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState('');
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<TutoringProblem | null>(null);

  async function send() {
    if (stars < 1) return;
    setPending(true);
    const result = await source.rate(request.id, stars, review);
    setPending(false);
    if (result.ok) onRated(result.value);
    else setProblem(result.problem);
  }

  return (
    <form
      className="border-rule flex flex-col gap-3 border-t pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <fieldset>
        <legend className="font-bold">How was the session?</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex size-11 cursor-pointer items-center justify-center">
              <input
                type="radio"
                name={`${id}-stars`}
                value={n}
                checked={stars === n}
                onChange={() => setStars(n)}
                className="sr-only"
              />
              <Star
                className={cn('size-8', n <= stars ? 'fill-sun text-paper-tag-fg' : 'text-ink-2')}
                aria-hidden="true"
              />
              <span className="sr-only">
                {n} star{n === 1 ? '' : 's'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${id}-review`} className="font-bold">
        Anything to say? <span className="text-ink-2 font-normal">Only the tutor sees it.</span>
      </label>
      <div className="field field-area">
        <textarea
          id={`${id}-review`}
          rows={2}
          maxLength={500}
          value={review}
          onChange={(e) => setReview(e.target.value)}
        />
      </div>
      {problem ? <Notice tone="error">{PROBLEM_MESSAGES[problem]}</Notice> : null}
      <button type="submit" className="btn btn-ink self-start" disabled={pending || stars < 1}>
        Send rating
      </button>
    </form>
  );
}

function TutorSide({
  mine,
  source,
  nowMs,
  onProfile,
}: {
  mine: MyTutoring;
  source: TutorSource;
  nowMs: number;
  onProfile: (profile: NonNullable<MyTutoring['profile']>) => void;
}) {
  const application = mine.application;
  return (
    <>
      {application && application.status !== 'approved' ? (
        <section aria-labelledby="application-h" className="panel flex flex-col gap-2 p-5">
          <h2 id="application-h" className="display text-[30px]">
            Your application to tutor
          </h2>
          <p>{Card.applicationLine(application.status)}</p>
          {application.note ? <p className="text-ink-2">“{application.note}”</p> : null}
          {application.status === 'changes_requested' || application.status === 'rejected' ? (
            <Link href={SiteRoutes.becomeTutor} className="btn btn-ink self-start">
              Apply again
            </Link>
          ) : null}
        </section>
      ) : null}
      {mine.profile ? (
        <>
          <ReceivedSection source={source} nowMs={nowMs} />
          <section aria-labelledby="profile-h" className="flex flex-col gap-4">
            <h2 id="profile-h" className="display text-[36px]">
              Your tutor profile
            </h2>
            <TutorProfileForm profile={mine.profile} source={source} onSaved={onProfile} />
          </section>
        </>
      ) : !application ? (
        <aside className="bg-paper-tag-bg text-paper-tag-fg flex flex-wrap items-center justify-between gap-4 rounded-[22px] p-5">
          <p className="text-[16.5px]">
            <strong>Got an A in a course unit?</strong> Earn by tutoring it.
          </p>
          <Link href={SiteRoutes.becomeTutor} className="btn btn-ink">
            Apply to tutor
          </Link>
        </aside>
      ) : null}
    </>
  );
}

function ReceivedSection({ source, nowMs }: { source: TutorSource; nowMs: number }) {
  const [round, setRound] = useState(0);
  const [received, setReceived] = useLoaded(() => source.received(), round);
  return (
    <section aria-labelledby="received-h" className="flex flex-col gap-4">
      <h2 id="received-h" className="display text-[36px]">
        Requests to you
      </h2>
      {received.kind === 'loading' ? (
        <p role="status" className="text-ink-2">
          Loading requests to you
        </p>
      ) : received.kind === 'failed' ? (
        <LoadFailed problem={received.problem} onRetry={() => setRound((r) => r + 1)} />
      ) : received.value.length === 0 ? (
        <p className="text-ink-2">None yet. Students find you on the Tutors page.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {received.value.map((request) => (
            <ReceivedCard
              key={request.id}
              request={request}
              nowMs={nowMs}
              source={source}
              onChange={(next) =>
                setReceived(received.value.map((r) => (r.id === next.id ? next : r)))
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ReceivedCard({
  request,
  nowMs,
  source,
  onChange,
}: {
  request: ReceivedRequest;
  nowMs: number;
  source: TutorSource;
  onChange: (request: ReceivedRequest) => void;
}) {
  const id = useId();
  const card = new Card(request, nowMs);
  const [reason, setReason] = useState<string>(DECLINE_REASONS[0].key);
  const [declining, setDeclining] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<TutoringProblem | null>(null);

  async function answer(accept: boolean) {
    setPending(true);
    const result = accept
      ? await source.accept(request.id)
      : await source.decline(request.id, reason);
    setPending(false);
    if (result.ok) onChange(result.value);
    else setProblem(result.problem);
  }

  return (
    <li className="panel flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[19px] font-bold">
          {request.student.name}, {request.unit.code}
        </h3>
        <StatusPill request={request} nowMs={nowMs} />
      </div>
      {request.student.programme ? (
        <p className="text-ink-2 text-[15px]">{request.student.programme}</p>
      ) : null}
      <p className="text-[16.5px]">“{request.message}”</p>
      <p className="text-ink-2 text-[15px]">Times: {request.preferredTimes.join(', ')}</p>
      <p className="text-ink-2 text-[15px]">{card.detail}</p>
      {card.status === 'open' ? (
        declining ? (
          <div className="flex flex-col gap-3">
            <label htmlFor={`${id}-reason`} className="font-bold">
              Why not? The student sees this.
            </label>
            <div className="field">
              <select
                id={`${id}-reason`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {DECLINE_REASONS.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-ink"
                disabled={pending}
                onClick={() => void answer(false)}
              >
                Decline request
              </button>
              <button type="button" className="btn btn-line" onClick={() => setDeclining(false)}>
                Back
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-cobalt"
              disabled={pending}
              onClick={() => void answer(true)}
            >
              Accept and share my contact
            </button>
            <button type="button" className="btn btn-line" onClick={() => setDeclining(true)}>
              Decline
            </button>
          </div>
        )
      ) : null}
      {request.rating ? (
        <p className="flex items-center gap-1.5 font-bold">
          <Star className="fill-sun text-paper-tag-fg size-5" aria-hidden="true" />
          Rated {request.rating.stars} of 5
          {request.rating.review ? `: “${request.rating.review}”` : ''}
        </p>
      ) : null}
      {problem ? <Notice tone="error">{PROBLEM_MESSAGES[problem]}</Notice> : null}
    </li>
  );
}
