'use client';

import { Award } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ProgressBar, SectionTitle } from '@/components/app/bits';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { createRewardsSource } from '../models/create-rewards-source';
import {
  BADGES,
  type PointsEntry,
  type RewardsResult,
  type RewardsSource,
  type RewardsSummary,
  RewardsView,
} from '../models/rewards';

const STATE_TAG: Record<string, string> = {
  Ready: 'tag-daily',
  Waiting: 'tag-paper',
  Expired: 'bg-surface text-mute',
  'Taken back': 'bg-surface text-red-text',
};

function Balance({ summary }: { summary: RewardsSummary }) {
  const view = new RewardsView(summary);
  return (
    <section aria-labelledby="balance-h" className="panel flex flex-col gap-5 p-5 sm:p-6">
      <h2 id="balance-h" className="sr-only">
        Your points
      </h2>
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <p className="flex flex-col">
          <span className="display text-[clamp(56px,9vw,88px)] leading-none">
            {summary.available}
          </span>
          <span className="text-[16.5px] font-bold">
            {summary.available === 1 ? 'point ready' : 'points ready'}
          </span>
        </p>
        <p className="flex flex-col">
          <span className="display text-ink-2 text-[40px] leading-none">{summary.pending}</span>
          <span className="text-ink-2 text-[15.5px] font-semibold">waiting</span>
        </p>
      </div>
      {/* TODO(content): how points are spent (Pro days) arrives with R2. */}
      <p className="text-ink-2 text-[15.5px]">
        Points come from uploads that go live. New points wait a few days before you can use them,
        in case an upload is taken down. Soon you can spend them on Pro.
      </p>
      <div className="flex flex-col gap-2">
        <ProgressBar value={view.weekShare} label={view.weekLine} />
        <p className="text-[14.5px] font-semibold">
          {view.weekLine}
          {view.weekFull ? '. The limit is reached; it starts again on Monday.' : ''}
        </p>
      </div>
    </section>
  );
}

function Badges({ summary }: { summary: RewardsSummary }) {
  return (
    <section aria-labelledby="badges-h" className="panel flex flex-col gap-4 p-5">
      <SectionTitle id="badges-h" className="text-[26px] sm:text-[28px]">
        Badges
      </SectionTitle>
      {summary.badges.length === 0 ? (
        <p className="text-ink-2 text-[15.5px]">
          Your first upload that goes live earns the Helper badge.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {summary.badges.map((b) => (
            <li key={b.badge} className="flex items-start gap-3">
              <span className="bg-sun text-on-sun grid size-11 flex-none place-items-center rounded-full">
                <Award className="size-6" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[16.5px] font-bold">{BADGES[b.badge].name}</span>
                <span className="text-ink-2 block text-[14.5px]">{BADGES[b.badge].line}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HistoryRow({ entry }: { entry: PointsEntry }) {
  const label = RewardsView.stateLabel(entry);
  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[16.5px] leading-snug font-bold">{RewardsView.title(entry)}</p>
        <span
          className={cn(
            'display flex-none text-[24px] leading-none',
            entry.amount < 0 && 'text-red-text',
          )}
        >
          {RewardsView.signed(entry.amount)}
          <span className="sr-only"> points</span>
        </span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <p className="text-ink-2 text-[14.5px]">{RewardsView.note(entry)}</p>
        <span className={cn('tag flex-none', STATE_TAG[label])}>{label}</span>
      </div>
    </li>
  );
}

function History({ summary }: { summary: RewardsSummary }) {
  return (
    <section aria-labelledby="history-h" className="panel flex flex-col gap-4 p-5">
      <SectionTitle id="history-h" className="text-[26px] sm:text-[28px]">
        Points history
      </SectionTitle>
      {summary.history.length === 0 ? (
        <p className="text-ink-2 text-[15.5px]">
          Nothing yet.{' '}
          <Link href={SiteRoutes.upload} className="text-link font-bold underline">
            Upload notes or a past paper
          </Link>{' '}
          and your points show here once a moderator approves it.
        </p>
      ) : (
        <ul className="flex flex-col divide-y-2 divide-[var(--rule)]">
          {summary.history.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Points ready and waiting, this week's limit, badges and history (read in the browser). */
export function RewardsScreen({ source: sourceProp }: { source?: RewardsSource }) {
  const [source] = useState<RewardsSource>(() => sourceProp ?? createRewardsSource());
  const [result, setResult] = useState<RewardsResult | null>(null);
  const [round, setRound] = useState(0);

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
        Loading your points…
      </p>
    );
  }
  if (!result.ok && result.problem === 'signed_out') {
    return (
      <p className="panel text-ink-2 p-5 text-[15.5px]">
        <Link
          href={ReturnTo.append(SiteRoutes.login, SiteRoutes.rewards)}
          className="text-link font-bold underline"
        >
          Log in
        </Link>{' '}
        to see your points and badges.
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
  return (
    <div className="wide:grid-cols-[1fr_400px] grid gap-6">
      <div className="flex min-w-0 flex-col gap-6">
        <Balance summary={result.summary} />
        <History summary={result.summary} />
      </div>
      <div className="flex flex-col gap-6">
        <Badges summary={result.summary} />
      </div>
    </div>
  );
}
