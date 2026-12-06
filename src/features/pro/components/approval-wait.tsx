'use client';

import { CircleCheck, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SiteRoutes } from '@/lib/routes';
import {
  APPROVAL_WINDOW_MS,
  countdownLabel,
  type PaymentRequest,
  type PaymentSource,
  type PaymentStatus,
} from '../models/payment';
import { type Plan, shortDate } from '../models/plan';
import { NotLiveNote } from './pay-bits';

const TICK_MS = 250;

/** Watches a payment request until it is approved, fails or runs out of time. */
export function useApproval(
  request: PaymentRequest | null,
  source: PaymentSource,
  pollMs: number,
): { status: PaymentStatus | null; secondsLeft: number } {
  // Keyed by request id, so sending the request again starts fresh.
  const [seen, setSeen] = useState<{ id: string; status: PaymentStatus; left: number } | null>(
    null,
  );

  useEffect(() => {
    if (!request) return;
    let live = true;
    let status: PaymentStatus = 'pending';
    let polled = 0;
    const timer = setInterval(() => {
      const left = Math.max(0, (request.expiresAtMs - Date.now()) / 1000);
      setSeen({ id: request.id, status, left });
      polled += TICK_MS;
      if (polled < pollMs || status !== 'pending') return;
      polled = 0;
      void source.status(request.id).then((s) => {
        if (!live) return;
        status = s;
        setSeen({ id: request.id, status: s, left });
        if (s !== 'pending') clearInterval(timer);
      });
    }, TICK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [request, source, pollMs]);

  if (!request) return { status: null, secondsLeft: 0 };
  if (seen?.id !== request.id) return { status: 'pending', secondsLeft: APPROVAL_WINDOW_MS / 1000 };
  return { status: seen.status, secondsLeft: seen.left };
}

/** "Waiting for approval, 1:42 left" */
export function WaitingPill({ secondsLeft }: { secondsLeft: number }) {
  return (
    <p className="bg-note-bg text-note-fg flex items-center gap-2.5 self-center rounded-full px-5 py-3 text-[16px] font-bold">
      <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span>
        Waiting for approval, <span className="tabular-nums">{countdownLabel(secondsLeft)}</span>{' '}
        left
      </span>
    </p>
  );
}

/** Pro is on (or would be, outside preview). */
export function PaidState({ plan, nowMs }: { plan: Plan; nowMs: number }) {
  return (
    <section role="status" className="flex flex-col items-start gap-4">
      <CircleCheck className="text-green-text size-14" aria-hidden="true" />
      <h2
        ref={(el) => el?.focus()}
        tabIndex={-1}
        className="display text-[clamp(40px,8vw,60px)] outline-none"
      >
        Pro is on
      </h2>
      <p className="text-[17px]">
        {plan.title} runs until {shortDate(plan.endsAfter(new Date(nowMs)))}. Ask Magezi as much as
        you need.
      </p>
      <NotLiveNote />
      <Link href={SiteRoutes.appHome} className="btn btn-sun">
        Back to studying
      </Link>
    </section>
  );
}
