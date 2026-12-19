import { ApiMageziSource } from './api-magezi-source';
import type { MageziSource } from './magezi';
import { PreviewMageziSource } from './preview-magezi-source';

export interface MageziSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
}

/**
 * Same rule as sign-in (credits belong to the API's session): production and
 * NEXT_PUBLIC_AUTH_MODE=api ask the API; elsewhere the preview's canned answers.
 */
export function createMageziSource(
  env: MageziSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): MageziSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewMageziSource();
  return new ApiMageziSource(env.apiUrl ?? 'http://localhost:4000');
}
