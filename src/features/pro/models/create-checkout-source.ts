import { ApiCheckoutSource } from './api-checkout-source';
import { PreviewAutoRenewSource } from './auto-renew';
import type { CheckoutSource } from './checkout';
import { PreviewCheckoutSource } from './preview-checkout-source';

export interface CheckoutSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
}

/**
 * Same rule as sign-in (paying needs the API's session): production and
 * NEXT_PUBLIC_AUTH_MODE=api pay through the API; elsewhere the preview.
 */
export function createCheckoutSource(
  env: CheckoutSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): CheckoutSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) {
    return new PreviewCheckoutSource(
      undefined,
      undefined,
      undefined,
      PreviewAutoRenewSource.forBrowser(),
    );
  }
  return new ApiCheckoutSource(env.apiUrl ?? 'http://localhost:4000');
}
