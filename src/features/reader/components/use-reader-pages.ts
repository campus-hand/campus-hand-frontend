'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PROCESSING_RETRY_MS,
  type ReaderPagesResult,
  type ReaderPagesSource,
} from '../models/reader-pages';

/**
 * Loads a file's pages and keeps them fresh: asks again while the pages are
 * being made, and `reload()` fetches new links (they expire after 30 minutes).
 * `result` is null while the first answer is on its way.
 */
export function useReaderPages(
  source: ReaderPagesSource,
  resourceId: string,
  retryMs: number = PROCESSING_RETRY_MS,
): { result: ReaderPagesResult | null; reload: () => void } {
  const [result, setResult] = useState<ReaderPagesResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void source.load(resourceId).then((next) => {
      if (!live.current) return;
      setResult(next);
      if (next.status === 'processing') {
        timer = setTimeout(() => setAttempt((n) => n + 1), retryMs);
      }
    });
    return () => {
      live.current = false;
      if (timer) clearTimeout(timer);
    };
  }, [source, resourceId, retryMs, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { result, reload };
}
