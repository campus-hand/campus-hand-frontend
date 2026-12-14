import type { RewardsResult, RewardsSource } from './rewards';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sample points for the preview build (no API). The numbers are made up to
 * fill the screen; the real rules live in the backend.
 */
export class PreviewRewardsSource implements RewardsSource {
  readonly mode = 'preview' as const;

  constructor(private readonly now: () => number = () => Date.now()) {}

  summary(): Promise<RewardsResult> {
    const now = this.now();
    const ago = (days: number) => new Date(now - days * DAY_MS);
    const year = (from: Date) => new Date(from.getTime() + 365 * DAY_MS);
    const entry = (
      id: string,
      title: string,
      amount: number,
      days: number,
      wait: number,
      extra: { reason?: 'upload_approved' | 'takedown'; cappedFrom?: number } = {},
    ) => {
      const earnedAt = ago(days);
      const availableAt = new Date(earnedAt.getTime() + wait * DAY_MS);
      return {
        id,
        amount,
        reason: extra.reason ?? ('upload_approved' as const),
        resource: { id: `r-${id}`, title },
        earnedAt,
        availableAt,
        expiresAt: year(earnedAt),
        state: availableAt.getTime() > now ? ('pending' as const) : ('available' as const),
        cappedFrom: extra.cappedFrom ?? null,
      };
    };
    return Promise.resolve({
      ok: true,
      summary: {
        available: 36,
        pending: 24,
        week: { earned: 24, cap: 80 },
        history: [
          entry('p1', 'Tree traversals cheat sheet', 24, 1, 6),
          entry('p2', 'CSC 2104 final exam 2024, with answers', 36, 12, 6),
          entry('p3', 'Week 3 tutorial answers', 12, 20, 6),
          entry('p4', 'Week 3 tutorial answers', -12, 15, 6, { reason: 'takedown' }),
        ],
        badges: [
          { badge: 'helper', awardedAt: ago(20) },
          { badge: 'founding_contributor', awardedAt: ago(20) },
        ],
      },
    });
  }
}
