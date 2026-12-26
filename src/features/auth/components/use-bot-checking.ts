'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { type BotCheck, noBotCheck } from '../models/bot-check';

/**
 * Starts the bot check as the form opens and says whether its token is still
 * on the way, so the submit button can wait ("Checking…") instead of sending
 * a request the API would refuse.
 */
export function useBotChecking(check: BotCheck | undefined, enabled = true): boolean {
  const active = enabled && check ? check : noBotCheck;
  useEffect(() => active.prepare(), [active]);
  return useSyncExternalStore(
    active.subscribe,
    () => active.isChecking(),
    () => false,
  );
}
