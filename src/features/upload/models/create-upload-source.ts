import { TurnstileBotCheck } from '@/features/auth/models/bot-check';
import { ApiUploadSource } from './api-upload-source';
import { DeviceClaimStore } from './device-claim';
import { PreviewUploadSource } from './preview-upload-source';
import type { UploadSource } from './upload';

export interface UploadSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
  /** NEXT_PUBLIC_TURNSTILE_SITE_KEY: turns the visitors' bot check on. */
  turnstileSiteKey?: string;
}

/**
 * Same rule as sign-in (uploads belong to the API's session): production
 * and NEXT_PUBLIC_AUTH_MODE=api upload through the API; elsewhere the preview.
 */
export function createUploadSource(
  env: UploadSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  },
): UploadSource {
  const claims = DeviceClaimStore.forBrowser();
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewUploadSource(undefined, undefined, claims);
  return new ApiUploadSource(
    env.apiUrl ?? 'http://localhost:4000',
    env.turnstileSiteKey ? new TurnstileBotCheck(env.turnstileSiteKey) : undefined,
    claims,
  );
}
