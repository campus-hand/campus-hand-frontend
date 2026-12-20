'use client';

import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { SiteRoutes } from '@/lib/routes';
import { ReturnTo } from '../models/return-to';
import { useAccount, useAuthFlow } from './account-context';

/** This page (path and query), to come back to after logging in or confirming. */
function here(): string {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * "Confirm your email or phone": starts the email code for a person whose
 * email is not confirmed, otherwise opens log in (where a phone can be
 * confirmed by SMS), then comes back here. It never promises a student check
 * that does not exist yet (owner, Dec 2026).
 */
export function ConfirmAccountButton({ className }: { className?: string }) {
  const account = useAccount();
  const { store } = useAuthFlow();
  const router = useRouter();

  function confirm() {
    if (account?.email && !account.emailVerified) {
      store?.start({ email: account.email, channel: 'email', reason: 'confirm' });
      router.push(ReturnTo.append(SiteRoutes.verifyEmail, here()));
      return;
    }
    router.push(ReturnTo.append(SiteRoutes.login, here()));
  }

  return (
    <button type="button" onClick={confirm} className={cn('btn btn-sun', className)}>
      Confirm your email or phone
    </button>
  );
}

/** "Log in", then back to this page. */
export function LogInButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push(ReturnTo.append(SiteRoutes.login, here()))}
      className={cn('btn btn-sun', className)}
    >
      Log in
    </button>
  );
}
