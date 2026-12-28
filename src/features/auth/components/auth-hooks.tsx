'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { AccountSource } from '../models/account';
import type { AuthClient, AuthErrorCode, AuthResult } from '../models/auth-client';
import type { AuthFlowStore } from '../models/auth-flow-store';
import { createAuthClient } from '../models/create-auth-client';
import { type Clock, ResendCountdown, systemClock } from '../models/otp-code';
import { ReturnTo } from '../models/return-to';
import { AccountSourceContext, FlowStoreContext } from './account-context';
import { useBotChecking } from './use-bot-checking';

// The light hooks live in account-context (app pages import them from there).
export { useAccount, useAuthFlow } from './account-context';

const AuthClientContext = createContext<AuthClient | null>(null);

let defaultClient: AuthClient | null = null;

/** Lets tests hand the screens a fake client, account source and an in-memory flow store. */
export function AuthProvider({
  client,
  flowStore,
  accountSource,
  children,
}: {
  client?: AuthClient;
  flowStore?: AuthFlowStore;
  accountSource?: AccountSource;
  children: ReactNode;
}) {
  return (
    <AuthClientContext.Provider value={client ?? null}>
      <FlowStoreContext.Provider value={flowStore ?? null}>
        <AccountSourceContext.Provider value={accountSource ?? null}>
          {children}
        </AccountSourceContext.Provider>
      </FlowStoreContext.Provider>
    </AuthClientContext.Provider>
  );
}

export function useAuthClient(): AuthClient {
  const injected = useContext(AuthClientContext);
  if (injected) return injected;
  defaultClient ??= createAuthClient();
  return defaultClient;
}

const noSubscribe = () => () => {};

/**
 * The page to finish on (?returnTo=). Read from the address bar after
 * hydration so the auth pages stay fully prerendered (no Suspense fallback).
 */
export function useReturnTo(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => ReturnTo.fromSearch(window.location.search),
    () => ReturnTo.DEFAULT,
  );
}

/** The ?error= code Google sign-in comes back with (read after hydration, like useReturnTo). */
export function useSignInError(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get('error'),
    () => null,
  );
}

/** Seconds left before "Resend" works; ticks once a second. */
export function useResendCountdown(sentAt: number | undefined, clock: Clock = systemClock) {
  const [, tick] = useState(0);
  const countdown = new ResendCountdown(sentAt, clock);
  const waiting = !countdown.canResend();

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [waiting, sentAt]);

  return countdown;
}

export interface FormError {
  code: AuthErrorCode;
  retryAfterSeconds?: number;
}

/** Runs one request at a time and keeps its error for the screen to show. */
export function useRequest() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  // Next keeps a visited screen alive but hidden (React <Activity>) and shows
  // it again on return. Effects are torn down when it hides, so release a held
  // "busy" state then; otherwise the screen comes back stuck on its spinner.
  useEffect(() => () => setPending(false), []);

  /**
   * `holdOnSuccess`: stay busy after success because the screen is about to
   * navigate away (stops a second tap while the next page loads).
   */
  async function run<T>(
    request: () => Promise<AuthResult<T>>,
    { holdOnSuccess = false } = {},
  ): Promise<AuthResult<T>> {
    setPending(true);
    setError(null);
    const result = await request().catch((): AuthResult<T> => ({ ok: false, error: 'unknown' }));
    if (!result.ok) setError({ code: result.error, retryAfterSeconds: result.retryAfterSeconds });
    if (!result.ok || !holdOnSuccess) setPending(false);
    return result;
  }

  return { pending, error, setError, run };
}

/** useBotChecking for the auth client's bot check (none in the preview). */
export function useAuthBotChecking(enabled = true): boolean {
  return useBotChecking(useAuthClient().botCheck, enabled);
}
