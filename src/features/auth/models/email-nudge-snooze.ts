import type { PreferenceStorage } from '@/features/theme/theme-store';

/**
 * "Not now" on the confirm-your-email nudge: hides it for that email until the
 * browser tab session ends (sessionStorage), so it comes back next visit.
 */
export class EmailNudgeSnooze {
  static readonly KEY = 'ch-email-nudge-later';

  constructor(private readonly storage: PreferenceStorage | null) {}

  isSnoozed(email: string): boolean {
    try {
      return this.storage?.getItem(EmailNudgeSnooze.KEY) === email.toLowerCase();
    } catch {
      return false;
    }
  }

  snooze(email: string): void {
    try {
      this.storage?.setItem(EmailNudgeSnooze.KEY, email.toLowerCase());
    } catch {
      // Storage blocked: hidden for this page view only.
    }
  }

  static forBrowser(): EmailNudgeSnooze {
    if (typeof window === 'undefined') return new EmailNudgeSnooze(null);
    try {
      return new EmailNudgeSnooze(window.sessionStorage);
    } catch {
      return new EmailNudgeSnooze(null);
    }
  }
}
