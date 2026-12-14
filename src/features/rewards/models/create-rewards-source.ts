import { ApiRewardsSource } from './api-rewards-source';
import { PreviewRewardsSource } from './preview-rewards-source';
import type { RewardsSource } from './rewards';

export interface RewardsSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
}

/**
 * Same rule as sign-in (points belong to the API's session): production and
 * NEXT_PUBLIC_AUTH_MODE=api read the API; elsewhere the preview.
 */
export function createRewardsSource(
  env: RewardsSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): RewardsSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewRewardsSource();
  return new ApiRewardsSource(env.apiUrl ?? 'http://localhost:4000');
}
