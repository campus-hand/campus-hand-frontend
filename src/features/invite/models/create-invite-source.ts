import { ApiInviteSource } from './api-invite-source';
import type { InviteSource } from './invite';
import { PreviewInviteSource } from './preview-invite-source';

export interface InviteSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
}

/**
 * Same rule as sign-in (invites belong to the API's session): production and
 * NEXT_PUBLIC_AUTH_MODE=api read the API; elsewhere the preview.
 */
export function createInviteSource(
  env: InviteSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): InviteSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewInviteSource();
  return new ApiInviteSource(env.apiUrl ?? 'http://localhost:4000');
}
