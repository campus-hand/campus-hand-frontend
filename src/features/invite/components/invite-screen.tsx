'use client';

import { Award, Check, Copy, MessageSquareText, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Avatar, SectionTitle } from '@/components/app/bits';
import { ReturnTo } from '@/features/auth/models/return-to';
import { WhatsAppBadge } from '@/features/landing/icons/whatsapp-badge';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { createInviteSource } from '../models/create-invite-source';
import {
  type InviteResult,
  type InviteSource,
  type InviteSummary,
  looksLikeCode,
  normaliseCode,
} from '../models/invite';
import { FRIEND_STATUS, InviteMessage, InviteView, JOIN_PROBLEM } from '../models/invite-view';

const noSubscribe = () => () => {};

/** The ?code= an invite link sent the friend here with (read after hydration). */
function useInviteCode(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => {
      const code = new URLSearchParams(window.location.search).get('code');
      return code && looksLikeCode(code) ? normaliseCode(code) : null;
    },
    () => null,
  );
}

const JOINED_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Africa/Kampala',
});

function Progress({ summary }: { summary: InviteSummary }) {
  const view = new InviteView(summary);
  if (view.paused) {
    return (
      <section aria-labelledby="progress-h" className="panel flex flex-col gap-2 p-5">
        <SectionTitle id="progress-h" className="text-[26px] sm:text-[28px]">
          Toward your next free week
        </SectionTitle>
        <p className="text-ink-2 text-[15.5px]">{view.nextWeekLine}</p>
      </section>
    );
  }
  const rules = summary.rules!;
  return (
    <section
      aria-labelledby="progress-h"
      className="bg-forest text-on-forest flex flex-col gap-4 rounded-[20px] p-5 shadow-[inset_0_0_0_2.5px_var(--edge),5px_5px_0_var(--drop)]"
    >
      <h2 id="progress-h" className="display text-[26px] sm:text-[30px]">
        Toward your next free week
      </h2>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="display text-[64px] leading-none">
          {view.towardWeek}
          <span className="text-[34px]">/{rules.friendsPerWeek}</span>
        </p>
        <span className="sticker display text-[18px]">{view.weeksLine}</span>
      </div>
      <ol
        aria-label={`${view.towardWeek} of ${rules.friendsPerWeek} coursemates toward your next free week`}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${rules.friendsPerWeek}, minmax(0, 1fr))` }}
      >
        {view.weekTicks.map((on, i) => (
          <li
            key={i}
            className={cn(
              'h-7 rounded-[7px] shadow-[inset_0_0_0_2px_var(--edge)]',
              on ? 'bg-sun' : 'bg-track',
            )}
          />
        ))}
      </ol>
      <p className="text-[16px] font-bold">{view.nextWeekLine}</p>
      {view.waitingLine ? <p className="text-[14.5px]">{view.waitingLine}</p> : null}
      <div className="bg-surface text-ink flex items-center gap-3 rounded-[18px] p-4 shadow-[inset_0_0_0_2px_var(--edge),3px_3px_0_var(--drop)]">
        <span className="bg-sun text-on-sun grid size-10 flex-none -rotate-[4deg] place-items-center rounded-[12px] shadow-[inset_0_0_0_2px_var(--edge)]">
          <Award className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15.5px] font-bold">{view.classBuilderTitle}</span>
          <span className="text-ink-2 block text-[14px]">{view.classBuilderLine}</span>
        </span>
      </div>
    </section>
  );
}

function ShareLink({ summary }: { summary: InviteSummary }) {
  const link = useMemo(
    () =>
      summary.code ? InviteMessage.linkFor(summary.code, process.env.NEXT_PUBLIC_SITE_URL) : '',
    [summary.code],
  );
  const [words, setWords] = useState(InviteMessage.DEFAULT);
  const [copied, setCopied] = useState<boolean | null>(null);
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === 'function',
    () => false,
  );
  const message = new InviteMessage(words, link);

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(link);
      ok = true;
    } catch {
      ok = false;
    }
    setCopied(ok);
    window.setTimeout(() => setCopied(null), 2500);
  }

  async function shareMore() {
    try {
      await navigator.share({ text: message.words.trim(), url: link });
    } catch {
      // Closed the share sheet, or the browser said no: nothing to do.
    }
  }

  if (!link) return null;
  return (
    <section aria-labelledby="share-h" className="panel flex flex-col gap-4 p-5">
      <SectionTitle id="share-h" className="text-[26px] sm:text-[28px]">
        Share your link
      </SectionTitle>
      <div className="bg-sunken flex min-h-[52px] items-center gap-2 rounded-[14px] py-1 pr-1 pl-3.5 shadow-[inset_0_0_0_2px_var(--edge)]">
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {InviteMessage.shown(link)}
        </span>
        <button type="button" className="btn btn-line min-h-11 flex-none" onClick={copy}>
          {copied ? (
            <Check className="size-5" aria-hidden="true" />
          ) : (
            <Copy className="size-5" aria-hidden="true" />
          )}
          {copied ? 'Copied' : copied === false ? 'Copy failed' : 'Copy'}
        </button>
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? 'Invite link copied' : ''}
      </span>
      <p className="text-ink-2 text-[14.5px]">
        Your code is <strong className="text-ink tracking-wider">{summary.code}</strong>. Friends
        can type it in if the link does not open.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <a
          href={message.whatsapp()}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-sun"
        >
          <WhatsAppBadge />
          Share on WhatsApp
        </a>
        <a href={message.sms()} className="btn btn-line">
          <MessageSquareText className="size-5" aria-hidden="true" />
          Send by SMS
        </a>
        <a href={message.x()} target="_blank" rel="noopener noreferrer" className="btn btn-line">
          Post on X
        </a>
        {canShare ? (
          <button type="button" className="btn btn-line" onClick={() => void shareMore()}>
            <Share2 className="size-5" aria-hidden="true" />
            More
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="invite-message" className="text-[15px] font-bold">
            Your message
          </label>
          <span
            id="invite-message-count"
            className={cn('text-[13.5px]', message.tooLongForSms ? 'text-red-text' : 'text-ink-2')}
          >
            {message.smsLine}
          </span>
        </div>
        <textarea
          id="invite-message"
          aria-describedby="invite-message-count invite-message-hint"
          value={words}
          onChange={(e) => setWords(e.target.value)}
          rows={3}
          maxLength={300}
          className="bg-surface rounded-[14px] p-3 text-[15.5px] shadow-[inset_0_0_0_2px_var(--edge)]"
        />
        <p id="invite-message-hint" className="text-ink-2 text-[13.5px]">
          Your link is added at the end.
        </p>
      </div>
    </section>
  );
}

function Friends({ summary }: { summary: InviteSummary }) {
  return (
    <section aria-labelledby="friends-h" className="panel flex flex-col gap-2 p-5">
      <SectionTitle id="friends-h" className="text-[26px] sm:text-[28px]">
        Your coursemates
      </SectionTitle>
      {summary.friends.length === 0 ? (
        <p className="text-ink-2 text-[15.5px]">
          No one has used your link yet. Share it in your class group to start.
        </p>
      ) : (
        <ul>
          {summary.friends.map((f, i) => {
            const s = FRIEND_STATUS[f.status];
            return (
              <li
                key={`${f.firstName}-${i}`}
                className="border-rule flex min-h-[66px] items-center gap-3 border-b last:border-b-0"
              >
                <Avatar initials={f.firstName.slice(0, 2).toUpperCase()} tone="forest" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold">{f.firstName}</span>
                  <span className="text-ink-2 block text-[14px]">
                    Joined {JOINED_DATE.format(f.joinedAt)}
                  </span>
                </span>
                <span className={cn('tag flex-none', s.tag)}>{s.label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** TODO(content): how-it-works copy (the design says "verify as a student or lecturer"; for now friends confirm an email or phone). */
function HowItWorks({ summary }: { summary: InviteSummary }) {
  const rules = summary.rules;
  return (
    <section id="how-it-works" aria-labelledby="how-h" className="panel flex flex-col gap-4 p-5">
      <SectionTitle id="how-h" className="text-[26px] sm:text-[28px]">
        How it works
      </SectionTitle>
      <ol className="grid gap-2.5">
        {[
          {
            title: 'Share your link',
            line: 'In your class group, by SMS or anywhere your coursemates are.',
          },
          {
            title: 'They join and confirm',
            line: rules
              ? `They confirm their email or phone and get ${InviteView.proLength(rules.friendDays)} free.`
              : 'They confirm their email or phone.',
          },
          {
            title: rules
              ? `Every ${rules.friendsPerWeek} = ${InviteView.proLength(rules.weekDays)} free`
              : 'Earn free Pro',
            line: rules
              ? `Reach ${rules.classBuilderFriends} for ${InviteView.proLength(rules.classBuilderDays)} and the Class builder badge.`
              : 'Free Pro for the friends who join.',
          },
        ].map((step, i) => (
          <li
            key={step.title}
            className="bg-paper flex items-start gap-3 rounded-[16px] p-3.5 shadow-[inset_0_0_0_2px_var(--edge)]"
          >
            <span className="display bg-sun text-on-sun grid size-9 flex-none place-items-center rounded-full text-[18px] shadow-[inset_0_0_0_2px_var(--edge)]">
              {i + 1}
            </span>
            <span>
              <span className="block text-[15.5px] font-bold">{step.title}</span>
              <span className="text-ink-2 block text-[14px]">{step.line}</span>
            </span>
          </li>
        ))}
      </ol>
      <ul className="text-ink-2 flex list-disc flex-col gap-1 pl-5 text-[14px]">
        <li>Only new accounts count.</li>
        <li>Friends must confirm their email or phone.</li>
        <li>One account per person. Extra accounts of your own do not count.</li>
        <li>Free weeks are added automatically and add up.</li>
      </ul>
    </section>
  );
}

/** For a new account: use the code from an invite link, or type one in. */
function UseInvite({
  summary,
  source,
  linkCode,
  onJoined,
}: {
  summary: InviteSummary;
  source: Pick<InviteSource, 'join' | 'inviter'>;
  linkCode: string | null;
  onJoined: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [inviter, setInviter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const ownLink = linkCode !== null && linkCode === normaliseCode(summary.code);
  const fromLink = linkCode !== null && !ownLink;

  useEffect(() => {
    if (!fromLink || !linkCode) return;
    let live = true;
    void source.inviter(linkCode).then((r) => {
      if (live && r.ok) setInviter(r.firstName);
    });
    return () => {
      live = false;
    };
  }, [fromLink, linkCode, source]);

  async function use(code: string) {
    setBusy(true);
    setMessage(null);
    const result = await source.join(code);
    setBusy(false);
    if (result.ok) {
      setMessage({
        text:
          result.status === 'joined'
            ? 'Done. Confirm your email or phone to get your free Pro days.'
            : 'Done. Your free Pro days are added.',
        error: false,
      });
      onJoined();
    } else {
      setMessage({ text: JOIN_PROBLEM[result.problem], error: true });
    }
  }

  if (!summary.canJoin && !message) return null;
  const days = summary.rules ? InviteView.proLength(summary.rules.friendDays) : 'free Pro days';
  return (
    <section aria-labelledby="use-invite-h" className="panel flex flex-col gap-3 p-5">
      <SectionTitle id="use-invite-h" className="text-[24px] sm:text-[26px]">
        {fromLink && inviter ? `${inviter} invited you` : 'Got an invite code?'}
      </SectionTitle>
      {summary.canJoin ? (
        fromLink ? (
          <>
            <p className="text-ink-2 text-[15.5px]">
              Use the invite and get {days} once your email or phone is confirmed.
            </p>
            <div>
              <button
                type="button"
                className="btn btn-sun"
                disabled={busy}
                aria-busy={busy}
                onClick={() => void use(linkCode!)}
              >
                {busy ? 'Using the invite…' : 'Use the invite'}
              </button>
            </div>
          </>
        ) : (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (looksLikeCode(typed)) void use(typed);
              else setMessage({ text: JOIN_PROBLEM.not_found, error: true });
            }}
          >
            <label htmlFor="invite-code" className="text-ink-2 text-[15px]">
              A coursemate’s code gives you {days} once your email or phone is confirmed.
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="invite-code"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={24}
                className="bg-surface min-h-11 min-w-0 flex-1 rounded-[13px] px-3 text-[16px] tracking-wider uppercase shadow-[inset_0_0_0_2px_var(--edge)]"
              />
              <button type="submit" className="btn btn-line" disabled={busy} aria-busy={busy}>
                {busy ? 'Checking…' : 'Use code'}
              </button>
            </div>
          </form>
        )
      ) : null}
      <p
        role="status"
        className={cn('text-[15px]', message?.error ? 'text-red-text' : 'text-ink-2')}
      >
        {message?.text ?? (ownLink ? 'That link is your own. Share it with your coursemates.' : '')}
      </p>
    </section>
  );
}

export function InviteScreen({ source: sourceProp }: { source?: InviteSource }) {
  const [source] = useState<InviteSource>(() => sourceProp ?? createInviteSource());
  const [result, setResult] = useState<InviteResult | null>(null);
  const [round, setRound] = useState(0);
  const linkCode = useInviteCode();

  useEffect(() => {
    let live = true;
    void source.summary().then((r) => {
      if (live) setResult(r);
    });
    return () => {
      live = false;
    };
  }, [source, round]);

  if (result === null) {
    return (
      <p role="status" className="text-ink-2 text-[15.5px]">
        Loading your invites…
      </p>
    );
  }
  if (!result.ok && result.problem === 'signed_out') {
    const back = linkCode ? SiteRoutes.inviteWith(linkCode) : SiteRoutes.invite;
    return (
      <p className="panel text-ink-2 p-5 text-[15.5px]">
        <Link
          href={ReturnTo.append(SiteRoutes.signup, back)}
          className="text-link font-bold underline"
        >
          Join free
        </Link>{' '}
        or{' '}
        <Link
          href={ReturnTo.append(SiteRoutes.login, back)}
          className="text-link font-bold underline"
        >
          log in
        </Link>{' '}
        to get your invite link.
      </p>
    );
  }
  if (!result.ok) {
    return (
      <div role="alert" className="panel flex flex-col items-start gap-3 p-5">
        <p className="text-[15.5px]">
          We could not reach Campus Hand. Check your connection and try again.
        </p>
        <button type="button" className="btn btn-line" onClick={() => setRound((n) => n + 1)}>
          Try again
        </button>
      </div>
    );
  }
  const { summary } = result;
  return (
    <div className="wide:grid-cols-[1fr_400px] grid gap-6">
      <div className="flex min-w-0 flex-col gap-6">
        <UseInvite
          summary={summary}
          source={source}
          linkCode={linkCode}
          onJoined={() => setRound((n) => n + 1)}
        />
        <Progress summary={summary} />
        <ShareLink summary={summary} />
        <Friends summary={summary} />
      </div>
      <div className="flex flex-col gap-6">
        {summary.invitedBy ? (
          <p className="panel text-ink-2 p-4 text-[15px]">
            <strong className="text-ink">{summary.invitedBy.firstName}</strong> invited you to
            Campus Hand.
          </p>
        ) : null}
        <HowItWorks summary={summary} />
      </div>
    </div>
  );
}
