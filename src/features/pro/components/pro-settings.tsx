'use client';

import { CircleCheck, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccount } from '@/features/auth/components/account-context';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { proSettingsContent as copy } from '../content/pro-settings';
import {
  type AutoRenewLookup,
  type AutoRenewSource,
  createAutoRenewSource,
} from '../models/auto-renew';
import { shortDate } from '../models/plan';
import { NotLiveNote } from './pay-bits';
import { planCatalog } from './plan-catalog';

let defaultSource: AutoRenewSource | null = null;

/** One auto-renew source for the app (the API or the preview, from the env). */
function defaultAutoRenewSource(): AutoRenewSource {
  defaultSource ??= createAutoRenewSource();
  return defaultSource;
}

type Step = 'idle' | 'confirm' | 'stopping' | 'stopped' | 'failed';

/**
 * Settings › Pro: when Pro ends (from /me), whether a card renews it, and
 * turning that off. The Pro already paid for stays.
 */
export function ProSettings({
  nowMs,
  source: sourceProp,
}: {
  nowMs: number;
  source?: AutoRenewSource;
}) {
  const [source] = useState<AutoRenewSource>(() => sourceProp ?? defaultAutoRenewSource());
  const account = useAccount();
  const [lookup, setLookup] = useState<AutoRenewLookup | null>(null);
  const [round, setRound] = useState(0);
  const [step, setStep] = useState<Step>('idle');

  useEffect(() => {
    let live = true;
    void source.renewing().then((result) => {
      if (live) setLookup(result);
    });
    return () => {
      live = false;
    };
  }, [source, round]);

  const proUntil = account?.hasProAt(new Date(nowMs)) ? account.proUntil : null;
  const until = proUntil ? shortDate(proUntil) : null;

  async function stop() {
    setStep('stopping');
    const result = await source.stop();
    setStep(result.ok ? 'stopped' : 'failed');
  }

  let body;
  if (lookup === null || account === undefined) {
    body = (
      <p className="text-ink-2 text-[16px]" aria-busy="true">
        {copy.loading}
      </p>
    );
  } else if (!lookup.ok && lookup.error === 'signed_out') {
    body = (
      <p className="text-[16px]">
        {copy.signedOut}{' '}
        <Link
          href={ReturnTo.append(SiteRoutes.login, SiteRoutes.settingsPro)}
          className="text-link font-bold underline"
        >
          {copy.logIn}
        </Link>
      </p>
    );
  } else if (!lookup.ok) {
    body = (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="notice notice-error">
          {copy.loadFailed}
        </p>
        <button type="button" className="btn btn-line" onClick={() => setRound((r) => r + 1)}>
          {copy.tryAgain}
        </button>
      </div>
    );
  } else {
    const renewing = lookup.renewing;
    body = (
      <>
        <p className="flex items-center gap-2.5 text-[17px] font-bold">
          {until ? (
            <>
              <CircleCheck className="text-green-text size-5 flex-none" aria-hidden="true" />
              {copy.proUntil(until)}
            </>
          ) : (
            copy.free
          )}
        </p>
        {until ? null : (
          <Link href={SiteRoutes.pro} className="btn btn-sun self-start">
            {copy.getPro}
          </Link>
        )}

        {step === 'stopped' ? (
          <section role="status" className="bg-sunken flex flex-col gap-2 rounded-[18px] p-5">
            <h3
              ref={(el) => el?.focus()}
              tabIndex={-1}
              className="text-[17px] font-bold outline-none"
            >
              {copy.stoppedTitle}
            </h3>
            <p className="text-[15.5px]">
              {copy.confirmBody(until)} {copy.stoppedBody}
            </p>
          </section>
        ) : renewing.length > 0 ? (
          <div className="bg-sunken flex flex-col gap-4 rounded-[18px] p-5">
            <div className="flex flex-col gap-1.5">
              <h3 className="flex items-center gap-2.5 text-[17px] font-bold">
                <Repeat className="text-green-text size-5" aria-hidden="true" />
                {copy.renewingTitle}
              </h3>
              <p className="text-[15.5px]">
                {copy.renewingBody(renewing.map((r) => r.title(planCatalog)).join(' and '))}
              </p>
            </div>
            {step === 'idle' ? (
              <button
                type="button"
                className="btn btn-line self-start"
                onClick={() => setStep('confirm')}
              >
                {copy.turnOff}
              </button>
            ) : (
              <div role="group" aria-labelledby="renew-confirm-h" className="flex flex-col gap-3">
                <h4
                  id="renew-confirm-h"
                  ref={(el) => {
                    if (step === 'confirm') el?.focus();
                  }}
                  tabIndex={-1}
                  className="text-[16px] font-bold outline-none"
                >
                  {copy.confirmTitle}
                </h4>
                <p className="text-[15.5px]">{copy.confirmBody(until)}</p>
                {step === 'failed' ? (
                  <p role="alert" className="notice notice-error">
                    {copy.stopFailed}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="btn btn-sun"
                    disabled={step === 'stopping'}
                    onClick={() => void stop()}
                  >
                    {step === 'stopping' ? copy.turningOff : copy.confirmYes}
                  </button>
                  <button
                    type="button"
                    className="btn btn-line"
                    disabled={step === 'stopping'}
                    onClick={() => setStep('idle')}
                  >
                    {copy.confirmNo}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-ink-2 text-[15.5px]">{copy.notRenewing}</p>
        )}
      </>
    );
  }

  return (
    <section
      id="pro"
      aria-labelledby="settings-pro-h"
      className="panel flex scroll-mt-6 flex-col gap-4 p-5 sm:p-6"
    >
      <h2 id="settings-pro-h" className="display text-[34px]">
        {copy.heading}
      </h2>
      {body}
      {source.mode === 'preview' ? <NotLiveNote /> : null}
    </section>
  );
}
