'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { mageziCopy as copy } from '../content/magezi-copy';
import { createMageziSource } from '../models/create-magezi-source';
import type { MageziSource } from '../models/magezi';
import { TrainingSwitch } from './training-switch';

type State = 'loading' | 'ready' | 'signed_out' | 'error';

/** Settings › Privacy: the "Help improve Campus Hand's AI" switch (each change is logged). */
export function AiPrivacySettings({ source }: { source?: MageziSource }) {
  const [magezi] = useState<MageziSource>(() => source ?? createMageziSource());
  const [state, setState] = useState<State>(magezi.mode === 'preview' ? 'ready' : 'loading');
  const [on, setOn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    void magezi.status().then((result) => {
      if (!live || result === null) return;
      if (result.ok) {
        setOn(result.status.trainingConsent);
        setState('ready');
      } else {
        setState(result.problem === 'signed_out' ? 'signed_out' : 'error');
      }
    });
    return () => {
      live = false;
    };
  }, [magezi]);

  async function change(value: boolean) {
    const before = on;
    setOn(value);
    setSaving(true);
    setMessage(null);
    const result = await magezi.setTrainingConsent(value);
    setSaving(false);
    if (result.ok) {
      setMessage({ text: copy.settings.saved, error: false });
    } else {
      setOn(before);
      setMessage({
        text: result.problem === 'signed_out' ? copy.settings.signedOut : copy.settings.failed,
        error: true,
      });
    }
  }

  return (
    <section aria-labelledby="privacy-h" className="panel flex flex-col gap-4 p-5">
      <h2 id="privacy-h" className="display text-[26px] sm:text-[28px]">
        {copy.settings.title}
      </h2>
      {state === 'loading' ? (
        <p className="text-ink-2 text-[16px]" aria-busy="true">
          {copy.gates.loading}
        </p>
      ) : state === 'signed_out' ? (
        <p className="text-ink-2 text-[16px]">
          <Link
            href={ReturnTo.append(SiteRoutes.login, SiteRoutes.settings)}
            className="text-link font-bold underline"
          >
            {copy.gates.login}
          </Link>{' '}
          {copy.settings.loginSuffix}
        </p>
      ) : state === 'error' ? (
        <p className="notice notice-error" role="alert">
          {copy.gates.error}
        </p>
      ) : (
        <>
          <TrainingSwitch checked={on} disabled={saving} onChange={(v) => void change(v)} />
          {message ? (
            <p
              className={message.error ? 'notice notice-error' : 'text-ink-2 text-[15px]'}
              role={message.error ? 'alert' : 'status'}
            >
              {message.text}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
