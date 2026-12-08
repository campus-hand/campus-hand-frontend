import { PreviewSession } from './account';
import { ApiAuthClient } from './api-auth-client';
import type { AuthClient } from './auth-client';
import { noBotCheck, TurnstileBotCheck } from './bot-check';
import { PreviewAuthClient } from './preview-auth-client';

export interface AuthClientEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
  siteUrl?: string;
  /** NEXT_PUBLIC_TURNSTILE_SITE_KEY: turns the bot check on. */
  turnstileSiteKey?: string;
}

/**
 * Picks the real API client or the click-through preview.
 *
 * Production always talks to the API. Elsewhere the preview is used unless
 * NEXT_PUBLIC_AUTH_MODE=api (set it on staging now that the API's sign-in is
 * live). The bot check runs only when a Turnstile site key is set.
 */
export function createAuthClient(
  env: AuthClientEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  },
): AuthClient {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewAuthClient(undefined, undefined, PreviewSession.forBrowser());
  return new ApiAuthClient(
    env.apiUrl ?? 'http://localhost:4000',
    env.siteUrl ?? 'http://localhost:3000',
    undefined,
    env.turnstileSiteKey ? new TurnstileBotCheck(env.turnstileSiteKey) : noBotCheck,
  );
}
