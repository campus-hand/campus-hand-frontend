import type {
  PointsEntry,
  RewardsResult,
  RewardsSource,
  SpendOffer,
  SpendOption,
  SpendResult,
} from './rewards';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sample points for the preview build (no API). The numbers and prices are
 * made up to fill the screen; the real rules live in the backend. Spending
 * works for the visit (nothing is saved).
 */
export class PreviewRewardsSource implements RewardsSource {
  readonly mode = 'preview' as const;
  private available = 36;
  private proUntilMs: number | null = null;
  private readonly spends: PointsEntry[] = [];
  private readonly offers: SpendOffer[] = [
    { option: 'day', days: 1, points: 12 },
    { option: 'week', days: 7, points: 72 },
    { option: 'month', days: 30, points: 240 },
  ];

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
    ): PointsEntry => {
      const earnedAt = ago(days);
      const availableAt = new Date(earnedAt.getTime() + wait * DAY_MS);
      return {
        id,
        amount,
        reason: extra.reason ?? 'upload_approved',
        resource: { id: `r-${id}`, title },
        earnedAt,
        availableAt,
        expiresAt: year(earnedAt),
        state: availableAt.getTime() > now ? 'pending' : 'available',
        cappedFrom: extra.cappedFrom ?? null,
        proDays: null,
      };
    };
    return Promise.resolve({
      ok: true,
      summary: {
        available: this.available,
        pending: 24,
        week: { earned: 24, cap: 80 },
        offers: this.offers,
        history: [
          ...this.spends,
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

  spend(option: SpendOption): Promise<SpendResult> {
    const offer = this.offers.find((o) => o.option === option);
    if (!offer) return Promise.resolve({ ok: false, problem: 'not_offered' });
    if (offer.points > this.available) return Promise.resolve({ ok: false, problem: 'not_enough' });
    const now = this.now();
    this.available -= offer.points;
    const from = Math.max(now, this.proUntilMs ?? now);
    this.proUntilMs = from + offer.days * DAY_MS;
    const at = new Date(now);
    this.spends.unshift({
      id: `spend-${this.spends.length + 1}`,
      amount: -offer.points,
      reason: 'spend',
      resource: null,
      earnedAt: at,
      availableAt: at,
      expiresAt: at,
      state: 'available',
      cappedFrom: null,
      proDays: offer.days,
    });
    return Promise.resolve({
      ok: true,
      points: offer.points,
      days: offer.days,
      proUntil: new Date(this.proUntilMs),
      available: this.available,
    });
  }
}
