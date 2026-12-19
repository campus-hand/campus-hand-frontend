/**
 * Contributor points and badges, as the Rewards screen shows them. Every
 * number (points per upload, the weekly limit, waiting days, what Pro costs
 * in points) comes from the API: the rules live in the backend, never in
 * this public code.
 */

export type PointsState = 'pending' | 'available' | 'expired';
export type BadgeKind = 'helper' | 'note_taker' | 'founding_contributor' | 'class_builder';
export type SpendOption = 'day' | 'week' | 'month';

/** Days of Pro the points can buy, at the price the API sets. */
export interface SpendOffer {
  readonly option: SpendOption;
  readonly days: number;
  readonly points: number;
}

export interface PointsEntry {
  readonly id: string;
  /** Negative when points were taken back or spent. */
  readonly amount: number;
  readonly reason: 'upload_approved' | 'takedown' | 'spend';
  readonly resource: { readonly id: string; readonly title: string } | null;
  readonly earnedAt: Date;
  readonly availableAt: Date;
  readonly expiresAt: Date;
  readonly state: PointsState;
  /** The full award, when the weekly limit cut it down. */
  readonly cappedFrom: number | null;
  /** Spends: the days of Pro bought. */
  readonly proDays: number | null;
}

export interface RewardsSummary {
  /** Ready to use. */
  readonly available: number;
  /** Still waiting. */
  readonly pending: number;
  readonly week: { readonly earned: number; readonly cap: number };
  /** Cheapest first. */
  readonly offers: readonly SpendOffer[];
  /** Newest first. */
  readonly history: readonly PointsEntry[];
  readonly badges: readonly { readonly badge: BadgeKind; readonly awardedAt: Date }[];
}

export type RewardsResult =
  { ok: true; summary: RewardsSummary } | { ok: false; problem: 'signed_out' | 'network' };

export type SpendResult =
  | { ok: true; points: number; days: number; proUntil: Date; available: number }
  | { ok: false; problem: 'not_enough' | 'not_offered' | 'signed_out' | 'too_many' | 'network' };

export interface RewardsSource {
  readonly mode: 'api' | 'preview';
  summary(): Promise<RewardsResult>;
  /** Swaps points ready to use for days of Pro. */
  spend(option: SpendOption): Promise<SpendResult>;
}

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Africa/Kampala',
});
const DAY_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Africa/Kampala',
});

/** TODO(content): badge names and lines (no design yet). */
export const BADGES: Record<BadgeKind, { name: string; line: string }> = {
  helper: { name: 'Helper', line: 'Your first upload went live.' },
  note_taker: { name: 'Note Taker', line: 'You keep sharing notes that help your class.' },
  founding_contributor: {
    name: 'Founding contributor',
    line: 'One of the first people to share at your university.',
  },
  class_builder: { name: 'Class builder', line: 'You brought a whole class of coursemates.' },
};

/** Words for the Rewards screen, worked out from what the API sent. */
export class RewardsView {
  constructor(private readonly summary: RewardsSummary) {}

  /** "+30", "−30", "0" */
  static signed(amount: number): string {
    if (amount > 0) return `+${amount}`;
    if (amount < 0) return `−${Math.abs(amount)}`;
    return '0';
  }

  /** "1 point", "30 points" */
  static points(n: number): string {
    return `${n} ${n === 1 ? 'point' : 'points'}`;
  }

  /** Share of the weekly limit used, 0 to 1. */
  get weekShare(): number {
    const { earned, cap } = this.summary.week;
    return cap > 0 ? Math.min(1, earned / cap) : 0;
  }

  /** "30 of 100 points this week" */
  get weekLine(): string {
    const { earned, cap } = this.summary.week;
    return `${earned} of ${RewardsView.points(cap)} this week`;
  }

  /** True once the week's limit is reached: later uploads this week earn nothing more. */
  get weekFull(): boolean {
    const { earned, cap } = this.summary.week;
    return cap > 0 && earned >= cap;
  }

  /** "1 day of Pro", "1 week of Pro", "30 days of Pro" */
  static proLength(days: number): string {
    if (days === 7) return '1 week of Pro';
    return `${days} ${days === 1 ? 'day' : 'days'} of Pro`;
  }

  /** "Pro until 21 Dec 2026" */
  static proUntil(date: Date): string {
    return `Pro until ${DAY_YEAR.format(date)}`;
  }

  /** What an offer still needs: null when the points ready cover it. */
  shortBy(offer: SpendOffer): number | null {
    const short = offer.points - this.summary.available;
    return short > 0 ? short : null;
  }

  /** What the history row is about. */
  static title(entry: PointsEntry): string {
    if (entry.reason === 'spend') return `Spent on ${RewardsView.proLength(entry.proDays ?? 0)}`;
    return entry.resource?.title ?? 'An upload that is no longer listed';
  }

  /** The small line under a history row. */
  static note(entry: PointsEntry): string {
    if (entry.reason === 'spend') return `Spent ${DAY.format(entry.earnedAt)}.`;
    if (entry.reason === 'takedown') {
      return `Taken back ${DAY.format(entry.earnedAt)}: the upload was removed.`;
    }
    const parts: string[] = [];
    if (entry.state === 'pending') parts.push(`Ready to use on ${DAY.format(entry.availableAt)}`);
    else if (entry.state === 'available') {
      parts.push(
        `Earned ${DAY.format(entry.earnedAt)}, use by ${DAY_YEAR.format(entry.expiresAt)}`,
      );
    } else parts.push(`Expired ${DAY_YEAR.format(entry.expiresAt)}`);
    if (entry.cappedFrom !== null) {
      parts.push(
        entry.amount === 0
          ? `the weekly limit was already reached (worth ${entry.cappedFrom})`
          : `cut from ${entry.cappedFrom} by the weekly limit`,
      );
    }
    return parts.join('; ') + '.';
  }

  static stateLabel(entry: PointsEntry): string {
    if (entry.reason === 'takedown') return 'Taken back';
    if (entry.reason === 'spend') return 'Spent';
    return { pending: 'Waiting', available: 'Ready', expired: 'Expired' }[entry.state];
  }
}
