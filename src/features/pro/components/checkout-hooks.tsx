'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { checkoutContent as copy } from '../content/checkout';
import type { CheckoutError, CheckoutRequest, CheckoutSource } from '../models/checkout';
import { createCheckoutSource } from '../models/create-checkout-source';

let defaultSource: CheckoutSource | null = null;

/** One checkout source for the app (the API or the preview, from the env). */
export function defaultCheckoutSource(): CheckoutSource {
  defaultSource ??= createCheckoutSource();
  return defaultSource;
}

/** Leaves Campus Hand for the partner's page (a full page load, not an iframe). */
export type Navigate = (url: string) => void;
const browserNavigate: Navigate = (url) => window.location.assign(url);

/**
 * Starts a checkout and sends the student to the partner's page. The button
 * stays busy while the page leaves; coming back with the browser's Back
 * button (or Next showing the screen again) frees it.
 */
export function useCheckout(source: CheckoutSource, navigate: Navigate = browserNavigate) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CheckoutError | null>(null);

  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    window.addEventListener('pageshow', restored);
    return () => {
      window.removeEventListener('pageshow', restored);
      setBusy(false);
    };
  }, []);

  async function start(request: CheckoutRequest) {
    setBusy(true);
    setError(null);
    const result = await source.start(request);
    if (result.ok) {
      navigate(result.redirectUrl);
      return;
    }
    setError(result.error);
    setBusy(false);
  }

  return { busy, error, start };
}

/** Why a checkout didn't start; "Log in" comes back to this page. */
export function CheckoutErrorNote({ error }: { error: CheckoutError | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="notice notice-error">
      {copy.errors[error]}{' '}
      {error === 'signed_out' ? (
        <Link
          className="font-bold underline"
          href={ReturnTo.append(
            SiteRoutes.login,
            `${window.location.pathname}${window.location.search}`,
          )}
        >
          {copy.logInToPay}
        </Link>
      ) : null}
    </p>
  );
}
