import { ApiPlaceSource } from './api-place-source';
import type { PlaceSource } from './place';
import { PreviewPlaceSource } from './preview-place-source';

export interface PlaceSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
}

/**
 * Same rule as sign-in (the place belongs to the API's session): production
 * and NEXT_PUBLIC_AUTH_MODE=api use the API; elsewhere the preview.
 */
export function createPlaceSource(
  env: PlaceSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): PlaceSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewPlaceSource();
  return new ApiPlaceSource(env.apiUrl ?? 'http://localhost:4000');
}
