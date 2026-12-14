'use client';

import Link from 'next/link';
import { SectionTitle } from '@/components/app/bits';
import { type FormEvent, useEffect, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { createUploadSource } from '../models/create-upload-source';
import { DeviceClaimStore } from '../models/device-claim';
import {
  claimCodeFrom,
  type ClaimResult,
  type MyUpload,
  type UploadSource,
} from '../models/upload';
import { AppealForm } from './appeal-form';
import { MyUploads } from './upload-rail';

const CLAIM_PROBLEM: Record<Exclude<ClaimResult, { ok: true }>['problem'], string> = {
  not_found: 'That code is not right, or its uploads were already claimed.',
  signed_out: 'Log in first, then enter the code.',
  too_many: 'Too many tries. Wait a minute, then try again.',
  network: 'We could not reach Campus Hand. Check your connection and try again.',
};

/** "Moved 2 uploads into your account." */
export function movedMessage(count: number): string {
  if (count === 0) return 'Nothing new to move: those uploads are already in your account.';
  return `Moved ${count === 1 ? 'one upload' : `${count} uploads`} into your account.`;
}

/** "Have a claim code?": for uploads shared without an account on another device. */
export function ClaimCodeForm({
  source,
  onClaimed,
}: {
  source: Pick<UploadSource, 'claim'>;
  onClaimed: (count: number) => void;
}) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = claimCodeFrom(code);
    if (!clean) {
      setMessage({ text: 'A claim code has 8 letters and digits, like K7QM-3XPA.', error: true });
      return;
    }
    setBusy(true);
    const result = await source.claim({ code: clean });
    setBusy(false);
    if (result.ok) {
      setCode('');
      setMessage({ text: movedMessage(result.claimed), error: false });
      onClaimed(result.claimed);
    } else {
      setMessage({ text: CLAIM_PROBLEM[result.problem], error: true });
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="claim-h"
      className="border-rule flex flex-col gap-2.5 border-t-2 pt-4"
    >
      <h3 id="claim-h" className="text-[16.5px] font-bold">
        Have a claim code?
      </h3>
      <p className="text-ink-2 text-[14.5px]">
        Shared something without an account on another phone or computer? Enter the code you were
        given.
      </p>
      <div className="flex gap-2">
        <label htmlFor="claimCode" className="sr-only">
          Claim code
        </label>
        <div className="field min-w-0 flex-1" data-invalid={message?.error ? '' : undefined}>
          <input
            id="claimCode"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="K7QM-3XPA"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={message ? 'claim-message' : undefined}
          />
        </div>
        <button type="submit" className="btn btn-line flex-none" disabled={busy} aria-busy={busy}>
          {busy ? 'Claiming…' : 'Claim'}
        </button>
      </div>
      <p
        id="claim-message"
        role="status"
        className={message?.error ? 'text-red-text text-[14.5px] font-semibold' : 'text-[14.5px]'}
      >
        {message?.text}
      </p>
    </form>
  );
}

/**
 * Your uploads, read in the browser (they belong to the session). First
 * moves any uploads this device shared without an account into the account.
 */
export function MyUploadsPanel({ source: sourceProp }: { source?: UploadSource }) {
  const [source] = useState<UploadSource>(() => sourceProp ?? createUploadSource());
  const [uploads, setUploads] = useState<MyUpload[] | null | 'signed_out'>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (source.mode === 'api') await DeviceClaimStore.forBrowser().moveInto(source);
      const mine = await source.myUploads();
      if (live) setUploads(mine ?? 'signed_out');
    })();
    return () => {
      live = false;
    };
  }, [source, round]);

  if (uploads === 'signed_out') {
    return (
      <section aria-labelledby="mine-h" className="panel flex flex-col gap-3 p-5">
        <SectionTitle id="mine-h" className="text-[26px] sm:text-[28px]">
          Your uploads
        </SectionTitle>
        <p className="text-ink-2 text-[15.5px]">
          <Link
            href={ReturnTo.append(SiteRoutes.login, SiteRoutes.upload)}
            className="text-link font-bold underline"
          >
            Log in
          </Link>{' '}
          to see your uploads and what the moderator said.
        </p>
      </section>
    );
  }

  return (
    <MyUploads
      uploads={uploads}
      appealSlot={(u) => (
        <AppealForm upload={u} source={source} onSent={() => setRound((r) => r + 1)} />
      )}
    >
      <p className="text-[15px]">
        <Link href={SiteRoutes.rewards} className="text-link font-bold underline">
          See your points and badges
        </Link>
      </p>
      <ClaimCodeForm source={source} onClaimed={(n) => n > 0 && setRound((r) => r + 1)} />
    </MyUploads>
  );
}
