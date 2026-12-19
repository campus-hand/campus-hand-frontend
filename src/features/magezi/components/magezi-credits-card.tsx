'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ProgressBar } from '@/components/app/bits';
import { SiteRoutes } from '@/lib/routes';
import { mageziCopy as copy } from '../content/magezi-copy';
import { createMageziSource } from '../models/create-magezi-source';
import { MageziAllowance, type MageziSource } from '../models/magezi';

type State = 'loading' | 'ready' | 'unknown';

/**
 * Home › Magezi credits: the student's credits from the API (free refill,
 * then the Pro pool). The preview shows the page's own numbers.
 */
export function MageziCreditsCard({
  fallback,
  source,
}: {
  /** The page's numbers, used in the preview. */
  fallback: { left: number; perRefill: number; unlimited?: boolean };
  source?: MageziSource;
}) {
  const [magezi] = useState<MageziSource>(() => source ?? createMageziSource());
  const [allowance, setAllowance] = useState(() => MageziAllowance.fromPage(fallback));
  const [state, setState] = useState<State>(magezi.mode === 'preview' ? 'ready' : 'loading');

  useEffect(() => {
    let live = true;
    void magezi.status().then((result) => {
      if (!live || result === null) return;
      if (result.ok) {
        setAllowance(result.status.allowance);
        setState('ready');
      } else {
        setState('unknown');
      }
    });
    return () => {
      live = false;
    };
  }, [magezi]);

  const meter = allowance.meter;
  return (
    <section aria-labelledby="credits-h" className="panel p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="credits-h" className="text-[17px] font-bold">
          {copy.credits.title}
        </h2>
        {state === 'ready' ? <span className="text-ink-2 text-[15px]">{meter.short}</span> : null}
      </div>
      {state === 'loading' ? (
        <p className="text-ink-2 mt-3 text-[15px]" aria-busy="true">
          {copy.credits.loading}
        </p>
      ) : state === 'unknown' ? (
        <p className="text-ink-2 mt-3 text-[15px]">{copy.credits.unknown}</p>
      ) : (
        <>
          <ProgressBar value={meter.share} label={allowance.label} className="mt-3 h-2" />
          {allowance.refillNote ? (
            <p className="text-ink-2 mt-2 text-[14.5px]">{allowance.refillNote}</p>
          ) : null}
        </>
      )}
      {allowance.onPro && state === 'ready' ? (
        <Link href={SiteRoutes.ask} className="text-link mt-4 inline-block text-[16px] font-bold">
          {copy.credits.ask}
        </Link>
      ) : (
        <Link href={SiteRoutes.pro} className="text-link mt-4 inline-block text-[16px] font-bold">
          {copy.usedUp.getPro}
        </Link>
      )}
    </section>
  );
}
