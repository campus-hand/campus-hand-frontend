'use client';

import { FileWarning, Loader2, LockKeyhole } from 'lucide-react';
import Link from 'next/link';
import { ConfirmAccountButton, LogInButton } from '@/features/auth/components/account-step-buttons';
import { cn } from '@/lib/utils';
import type { PagesNotice } from '../models/reader-pages';

/** Shown on the sheet instead of a page: pages being made, a gate, or a problem. */
export function PagesNoticeView({
  notice,
  onRetry,
  backHref,
  backLabel,
}: {
  notice: PagesNotice;
  onRetry: () => void;
  backHref: string;
  backLabel: string;
}) {
  const Icon = { waiting: Loader2, locked: LockKeyhole, problem: FileWarning }[notice.tone];
  return (
    <div
      role="status"
      className="sheet mx-auto flex max-w-[640px] flex-col items-center gap-4 px-6 py-12 text-center"
    >
      <Icon
        className={cn(
          'text-ink-2 size-10',
          notice.tone === 'waiting' && 'motion-safe:animate-spin',
        )}
        aria-hidden="true"
      />
      <h2 className="display text-[clamp(30px,6vw,40px)]">{notice.title}</h2>
      <p className="text-ink-2 max-w-[44ch] text-[16.5px]">{notice.body}</p>
      {notice.action === 'confirm' ? <ConfirmAccountButton /> : null}
      {notice.action === 'log_in' ? <LogInButton /> : null}
      {notice.action === 'retry' ? (
        <button type="button" onClick={onRetry} className="btn btn-line">
          Try again
        </button>
      ) : null}
      {notice.action === 'back' ? (
        <Link href={backHref} className="btn btn-line">
          Back to {backLabel}
        </Link>
      ) : null}
    </div>
  );
}
