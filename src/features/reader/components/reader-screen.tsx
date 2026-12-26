'use client';

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudCheck,
  CloudDownload,
  Download,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { ConfirmEmailNudge } from '@/features/auth/components/confirm-email-nudge';
import { MageziChat } from '@/features/magezi/components/magezi-chat';
import { MageziIcon } from '@/features/landing/icons/magezi-icon';
import {
  AddToShelfSheet,
  type ShelfUnitOption,
} from '@/features/shelf/components/add-to-shelf-sheet';
import type { DataMode } from '@/features/catalogue/models/data-mode';
import { useTheme } from '@/features/theme/use-theme';
import { cn } from '@/lib/utils';
import { createReaderPagesSource } from '../models/create-reader-pages-source';
import { PagesNotices, type ReaderPagesSource } from '../models/reader-pages';
import {
  clampPage,
  longSubtitle,
  type PageBlock,
  type ReaderPage,
  type ReaderResource,
  shortSubtitle,
} from '../models/resource';
import { PagesNoticeView } from './pages-notice-view';
import { RichTextView } from './rich-text-view';
import { useReaderPages } from './use-reader-pages';

/** Least time between two link refreshes caused by broken page images. */
const LINK_REFRESH_GAP_MS = 60_000;

function Block({ block }: { block: PageBlock }) {
  switch (block.kind) {
    case 'section':
      return <p className="text-[15px] font-extrabold tracking-[0.06em] uppercase">{block.text}</p>;
    case 'heading':
      return <p className="text-[19px] font-bold">{block.text}</p>;
    case 'paragraph':
      return (
        <p className="text-[17px]">
          <RichTextView text={block.text} />
        </p>
      );
    case 'question':
      return (
        <div className={cn(block.number && 'mt-[44px] first:mt-0')}>
          <p className="text-[17px] sm:text-[19px]">
            {block.number ? <strong className="mr-1.5">{block.number}</strong> : null}
            {block.part ? <span className="mr-1">{block.part}</span> : null}
            <RichTextView text={block.text} />
          </p>
          {block.marks ? (
            <p className="text-right text-[15px] opacity-75">({block.marks} marks)</p>
          ) : null}
        </div>
      );
  }
}

/**
 * One page: the sample text on a ruled sheet, or the image the API made of
 * the real page. A broken image usually means its link expired, so
 * `onImageError` fetches fresh links.
 */
function PageView({
  page,
  index,
  total,
  onImageError,
}: {
  page: ReaderPage;
  index: number;
  total: number;
  onImageError: () => void;
}) {
  const label = `Page ${index + 1} of ${total}`;
  if (page.kind === 'image') {
    return (
      <article aria-label={label} className="sheet mx-auto max-w-[920px] overflow-hidden">
        {/* Short-lived signed links to small WebP pages: next/image would re-fetch them through the optimiser for nothing. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={page.url}
          width={page.width}
          height={page.height}
          alt={label}
          onError={onImageError}
          className="block h-auto w-full bg-white"
        />
      </article>
    );
  }
  return (
    <article
      aria-label={label}
      className="sheet reader-sheet mx-auto max-w-[920px] px-5 py-[44px] pl-[84px] sm:pr-14 sm:pl-[130px]"
    >
      <div className="flex flex-col">
        {page.blocks.map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>
    </article>
  );
}

function PageThumb({ page, current }: { page: ReaderPage; current: boolean }) {
  const ring = current && 'shadow-[inset_0_0_0_3px_var(--cobalt),2px_2px_0_var(--drop)]';
  if (page.kind === 'image') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={page.url}
        alt=""
        loading="lazy"
        width={102}
        height={Math.round((102 * page.height) / page.width)}
        className={cn('block w-[102px] rounded-[6px] bg-white', ring)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn('sheet-thumb block h-[132px] w-[102px] rounded-[6px]', ring)}
    />
  );
}

/** Reader with Magezi: the page on a ruled sheet, page controls, Night, shelf and Magezi. */
export function ReaderScreen({
  resource,
  mode,
  pagesSource,
  backHref,
  backLabel,
  units,
  allowance,
  isPro,
}: {
  resource: ReaderResource;
  /** Where the file's details came from; its pages come from the same place. */
  mode: DataMode;
  /** For tests; otherwise made from `mode`. */
  pagesSource?: ReaderPagesSource;
  backHref: string;
  backLabel: string;
  units: readonly ShelfUnitOption[];
  allowance: { left: number; perRefill: number; unlimited?: boolean };
  isPro: boolean;
}) {
  const source = useMemo(() => pagesSource ?? createReaderPagesSource(mode), [pagesSource, mode]);
  const { result, reload } = useReaderPages(source, resource.id);
  // A broken page image usually means its link expired: fetch fresh links,
  // but at most once a minute, so a real outage can't loop.
  const lastRefresh = useRef(0);
  const refreshLinks = () => {
    const now = Date.now();
    if (now - lastRefresh.current < LINK_REFRESH_GAP_MS) return;
    lastRefresh.current = now;
    reload();
  };
  const pages = result?.status === 'ready' ? result.pages : [];
  const total = pages.length;
  const [wanted, setPage] = useState(resource.startPage);
  const page = clampPage(total, wanted);
  const [mageziOpen, setMageziOpen] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [onShelf, setOnShelf] = useState(false);
  const { store: theme, isNight } = useTheme();
  const go = (index: number) => setPage(clampPage(total, index));

  const shelfLabel = onShelf ? 'On your shelf' : 'Add to shelf';
  const ShelfIcon = onShelf ? CloudCheck : CloudDownload;

  const pager = (
    <div className="bg-surface inline-flex items-center rounded-[14px] shadow-[inset_0_0_0_2px_var(--edge)]">
      <button
        type="button"
        aria-label="Previous page"
        onClick={() => go(page - 1)}
        disabled={page === 0}
        className="flex size-11 items-center justify-center disabled:opacity-40"
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
      <span className="min-w-[110px] text-center text-[16px] font-bold" aria-live="polite">
        Page {page + 1} of {total}
      </span>
      <button
        type="button"
        aria-label="Next page"
        onClick={() => go(page + 1)}
        disabled={page === total - 1}
        className="flex size-11 items-center justify-center disabled:opacity-40"
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="bg-paper flex min-h-dvh flex-col">
      {/* Top bar */}
      <header className="border-rule bg-paper sticky top-0 z-30 flex items-center gap-3 border-b-2 px-3 py-2.5 sm:px-6">
        <Link
          href={backHref}
          aria-label={`Back to ${backLabel}`}
          className="hover:bg-sunken flex size-11 flex-none items-center justify-center rounded-full"
        >
          <ArrowLeft className="size-6" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[18px] font-bold sm:text-[20px]">{resource.title}</h1>
          <p className="text-ink-2 truncate text-[14.5px] sm:hidden">
            {shortSubtitle(resource, page, total)}
          </p>
          <p className="text-ink-2 hidden truncate text-[15px] sm:block">
            {longSubtitle(resource)}
          </p>
        </div>
        {total > 0 ? <div className="hidden md:block">{pager}</div> : null}
        <button
          type="button"
          onClick={() => setShelfOpen(true)}
          aria-label={shelfLabel}
          className={cn('btn btn-line size-11 p-0 sm:w-auto sm:px-4', onShelf && 'text-link')}
        >
          <ShelfIcon className="size-5" aria-hidden="true" />
          <span className="hidden sm:inline" aria-hidden="true">
            {shelfLabel}
          </span>
        </button>
        <button
          type="button"
          onClick={() => theme?.setNight(!isNight)}
          aria-label={isNight ? 'Switch to Day mode' : 'Switch to Night mode'}
          className="btn btn-line size-11 p-0 sm:w-auto sm:px-4"
        >
          {isNight ? (
            <Sun className="size-5" aria-hidden="true" />
          ) : (
            <Moon className="size-5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline" aria-hidden="true">
            {isNight ? 'Day' : 'Night'}
          </span>
        </button>
        {resource.sizeLabel ? (
          <button
            type="button"
            disabled
            title="Downloads start once uploads are live"
            aria-label={`Download, ${resource.sizeLabel} (not available in the preview)`}
            className="btn btn-line hidden px-4 disabled:opacity-60 lg:inline-flex"
          >
            <Download className="size-5" aria-hidden="true" />
            Download, {resource.sizeLabel}
          </button>
        ) : null}
      </header>
      {/* Slim, and outside the sticky bar, so it scrolls away instead of covering the note. */}
      <ConfirmEmailNudge variant="slim" />

      <div className="flex flex-1 lg:grid lg:grid-cols-[150px_1fr_440px]">
        {/* Page thumbnails (desktop) */}
        <nav aria-label="Pages" className="border-rule bg-sunken hidden border-r-2 lg:block">
          <ol className="sticky top-[74px] flex max-h-[calc(100dvh-74px)] flex-col items-center gap-5 overflow-y-auto py-6">
            {pages.map((p, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Page ${i + 1}`}
                  aria-current={i === page ? 'page' : undefined}
                  className="flex flex-col items-center gap-1.5"
                >
                  <PageThumb page={p} current={i === page} />
                  <span className={cn('text-[14px]', i === page ? 'font-extrabold' : 'text-ink-2')}>
                    {i + 1}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        {/* The page */}
        <main
          id="reader-page"
          className="bg-sunken min-w-0 flex-1 px-3 pt-4 pb-40 sm:px-8 sm:pt-8 lg:pb-12"
        >
          {total > 0 ? (
            <>
              <PageView page={pages[page]} index={page} total={total} onImageError={refreshLinks} />
              <div className="mt-5 flex justify-center md:hidden">{pager}</div>
            </>
          ) : result === null ? (
            <p role="status" className="text-ink-2 py-16 text-center text-[16.5px]">
              Opening the pages…
            </p>
          ) : result.status === 'ready' ? null : (
            <PagesNoticeView
              notice={PagesNotices.for(result, resource.kind)}
              onRetry={reload}
              backHref={backHref}
              backLabel={backLabel}
            />
          )}
        </main>

        {/* Magezi: right column on desktop, bottom panel on phones */}
        <aside
          aria-label="Magezi"
          className={cn(
            'border-edge bg-paper z-40 flex-col',
            'lg:sticky lg:top-[74px] lg:flex lg:h-[calc(100dvh-74px)] lg:border-l-2',
            mageziOpen
              ? 'fixed inset-x-0 bottom-0 flex max-h-[78dvh] rounded-t-[28px] border-t-2 shadow-[0_-6px_24px_rgb(0_0_0/0.18)] lg:static lg:max-h-none lg:rounded-none lg:border-t-0 lg:shadow-none'
              : 'hidden',
          )}
        >
          <div className="border-rule flex items-center gap-3 border-b px-5 py-4">
            <span className="bg-cobalt text-on-cobalt flex size-11 flex-none items-center justify-center rounded-[12px]">
              <MageziIcon className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[19px] font-bold">Magezi</h2>
              <p className="text-ink-2 text-[14.5px]">
                Answers from this file and your {resource.courseUnitCode} notes
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMageziOpen(false)}
              aria-label="Close Magezi"
              className="hover:bg-sunken flex size-11 items-center justify-center rounded-full lg:hidden"
            >
              <X className="size-6" aria-hidden="true" />
            </button>
          </div>
          <MageziChat
            scope="page"
            resourceId={resource.id}
            courseUnitCode={resource.courseUnitCode}
            pageNumber={total > 0 ? page + 1 : undefined}
            onOpenCitation={(citation) => {
              // A page of this file: turn to it here, keeping the conversation.
              if (citation.resourceId !== resource.id || !citation.page) return false;
              go(citation.page - 1);
              setMageziOpen(false);
              return true;
            }}
            suggestions={resource.suggestions}
            allowance={allowance}
            className="min-h-0 flex-1"
            bodyClassName="px-5 py-5"
            footerClassName="px-5 pb-5"
          />
        </aside>
      </div>

      {/* Phone: open Magezi */}
      {!mageziOpen ? (
        <div className="fixed inset-x-0 bottom-0 z-30 p-4 pb-[max(16px,env(safe-area-inset-bottom))] lg:hidden">
          <button
            type="button"
            onClick={() => setMageziOpen(true)}
            className="btn btn-cobalt w-full justify-between"
          >
            <span className="flex items-center gap-2.5">
              <MageziIcon className="size-5" />
              Ask Magezi about this page
            </span>
            <ChevronUp className="size-5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <AddToShelfSheet
        open={shelfOpen}
        onOpenChange={setShelfOpen}
        resource={{
          id: resource.id,
          title: resource.title,
          detail: `${resource.courseUnitCode}, ${resource.when}`,
          kind: resource.kind,
          stamp: resource.stamp,
          courseUnitCode: resource.courseUnitCode,
        }}
        units={units}
        isPro={isPro}
        onAdded={() => setOnShelf(true)}
      />
      {onShelf ? (
        <p role="status" className="sr-only">
          Added to My shelf.
        </p>
      ) : null}
    </div>
  );
}
