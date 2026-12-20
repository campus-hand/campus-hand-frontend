'use client';

import { Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { ConfirmAccountButton, LogInButton } from '@/features/auth/components/account-step-buttons';
import type { DataMode } from '@/features/catalogue/models/data-mode';
import { cn } from '@/lib/utils';
import { ApiRatingsSource } from '../models/api-ratings-source';
import { PreviewRatingsSource } from '../models/preview-ratings-source';
import { type RatingProblem, type RatingsSource, RatingWords } from '../models/ratings';

const STARS = [1, 2, 3, 4, 5] as const;

/** Ratings come from where the list came from (the server passes its mode). */
export function createRatingsSource(
  mode: DataMode,
  start: { id: string; average: number | null; count: number },
  apiUrl: string = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
): RatingsSource {
  return mode === 'api'
    ? new ApiRatingsSource(apiUrl)
    : new PreviewRatingsSource(new Map([[start.id, start]]));
}

/**
 * A past paper's star average and its "Rate" button. The stars sheet saves
 * 1 to 5 stars; rating again replaces the earlier rating.
 */
export function PastPaperRating({
  paperId,
  paperLabel,
  average: startAverage,
  count: startCount,
  mode,
  source: given,
}: {
  paperId: string;
  /** "Dec 2024 Paper 1", for the sheet and screen readers. */
  paperLabel: string;
  average: number | null;
  count: number;
  mode: DataMode;
  /** For tests; otherwise made from `mode`. */
  source?: RatingsSource;
}) {
  const source = useMemo(
    () =>
      given ?? createRatingsSource(mode, { id: paperId, average: startAverage, count: startCount }),
    [given, mode, paperId, startAverage, startCount],
  );
  const [stats, setStats] = useState({ average: startAverage, count: startCount });
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<RatingProblem | null>(null);

  async function openSheet() {
    setProblem(null);
    setOpen(true);
    const result = await source.summary(paperId);
    if (result.ok) {
      setStats({ average: result.summary.average, count: result.summary.count });
      const mine = result.summary.mine?.stars ?? null;
      setSaved(mine);
      setPicked((p) => p ?? mine);
    }
  }

  async function save() {
    if (picked === null) return;
    setBusy(true);
    const result = await source.rate(paperId, picked);
    setBusy(false);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setStats({ average: result.summary.average, count: result.summary.count });
    setSaved(picked);
    setOpen(false);
  }

  return (
    <span className="flex flex-none items-center gap-2">
      <span
        className="text-ink-2 inline-flex items-center gap-1 text-[15px]"
        aria-label={RatingWords.spoken(stats.average, stats.count)}
      >
        <Star className="size-4 fill-current" aria-hidden="true" />
        <span aria-hidden="true">{RatingWords.average(stats.average)}</span>
      </span>
      <button
        type="button"
        onClick={openSheet}
        aria-label={`Rate ${paperLabel}`}
        className="text-link min-h-11 rounded-[10px] px-2 text-[15px] font-bold hover:underline"
      >
        {saved ? 'Rated' : 'Rate'}
      </button>
      {saved !== null && !open ? (
        <span role="status" className="sr-only">
          You rated {paperLabel} {RatingWords.stars(saved)}.
        </span>
      ) : null}

      <BottomSheet open={open} onOpenChange={setOpen} title="Rate this paper">
        <p className="text-ink-2 mt-2 text-[16px]">{paperLabel}</p>
        <div
          role="radiogroup"
          aria-label="Stars"
          className="mt-5 flex justify-center gap-1 sm:justify-start"
        >
          {STARS.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={picked === n}
              aria-label={RatingWords.stars(n)}
              onClick={() => setPicked(n)}
              className="flex size-12 items-center justify-center rounded-full"
            >
              <Star
                className={cn(
                  'size-9',
                  picked !== null && n <= picked ? 'fill-sun text-ink' : 'text-ink-2',
                )}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
        {problem ? (
          <div role="alert" className="mt-4 flex flex-col gap-3">
            <p className="text-red-text text-[15.5px] font-semibold">
              {RatingWords.PROBLEMS[problem]}
            </p>
            {problem === 'confirm' ? <ConfirmAccountButton className="self-start" /> : null}
            {problem === 'signed_out' ? <LogInButton className="self-start" /> : null}
          </div>
        ) : null}
        <button
          type="button"
          onClick={save}
          disabled={picked === null || busy}
          className="btn btn-cobalt mt-6 w-full disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save rating'}
        </button>
      </BottomSheet>
    </span>
  );
}
