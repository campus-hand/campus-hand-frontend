'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { type Account, type AccountSource, createAccountSource } from '../models/account';
import { AuthFlowStore, type AuthFlowState } from '../models/auth-flow-store';

/*
 * The light half of the auth hooks: who is signed in, and the state handed
 * between auth screens. App pages (the confirm-email nudge, Pro, Settings)
 * import these from here, so they don't download the sign-in client, the bot
 * check and every sign-in screen's copy. `auth-hooks` re-exports them.
 */

export const FlowStoreContext = createContext<AuthFlowStore | null>(null);
export const AccountSourceContext = createContext<AccountSource | null>(null);

let defaultAccountSource: AccountSource | null = null;

/**
 * The signed-in account, read after the page loads: `undefined` until then,
 * `null` when signed out (or the API can't say). Read again each time the
 * component mounts or comes back into view, so it is fresh after a change.
 */
export function useAccount(): Account | null | undefined {
  const injected = useContext(AccountSourceContext);
  const source = injected ?? (defaultAccountSource ??= createAccountSource());
  const [account, setAccount] = useState<Account | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    source.current().then(
      (value) => {
        if (live) setAccount(value);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [source]);

  return account;
}

const serverFlow = { subscribe: () => () => {}, getSnapshot: () => undefined };

/**
 * State handed between screens. `undefined` while rendering on the server
 * (not read yet), `null` when there is none on this device.
 */
export function useAuthFlow(): {
  flow: AuthFlowState | null | undefined;
  store: AuthFlowStore | null;
} {
  const injected = useContext(FlowStoreContext);
  const store = injected ?? (typeof window === 'undefined' ? null : AuthFlowStore.forBrowser());
  const flow = useSyncExternalStore<AuthFlowState | null | undefined>(
    store?.subscribe ?? serverFlow.subscribe,
    store?.getSnapshot ?? serverFlow.getSnapshot,
    serverFlow.getSnapshot,
  );
  return { flow, store };
}
