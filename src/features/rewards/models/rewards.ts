/**
 * Contributor points and badges, as the Rewards screen shows them. Every
 * number (points per upload, the weekly limit, waiting days) comes from the
 * API: the rules live in the backend, never in this public code.
 */

export type PointsState = 'pending' | 'available' | 'expired';
export type BadgeKind = 'helper' | 'note_taker' | 'founding_contributor';

export interface PointsEntry {
  readonly id: string;
  /** Negative when points were taken back. */
  readonly amount: number;
  readonly reason: 'upload_approved' | 'takedown';
  readonly resource: { readonly id: string; readonly title: string } | null;
  readonly earnedAt: Date;
  readonly availableAt: Date;
  readonly expiresAt: Date;
  readonly state: PointsState;
  /** The full award, when the weekly limit cut it down. */
  readonly cappedFrom: number | null;
}

export interface RewardsSummary {
  /** Ready to use. */
  readonly available: number;
  /** Still waiting. */
  readonly pending: number;
  readonly week: { readonly earned: number; readonly cap: number };
  /** Newest first. */
  readonly history: readonly PointsEntry[];
  readonly badges: readonly { readonly badge: BadgeKind; readonly awardedAt: Date }[];
}

export type RewardsResult =
  { ok: true; summary: RewardsSummary } | { ok: false; problem: 'signed_out' | 'network' };

export interface RewardsSource {
  readonly mode: 'api' | 'preview';
  summary(): Promise<RewardsResult>;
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

  /** What the history row is about. */
  static title(entry: PointsEntry): string {
    return entry.resource?.title ?? 'An upload that is no longer listed';
  }

  /** The small line under a history row. */
  static note(entry: PointsEntry): string {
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
    return { pending: 'Waiting', available: 'Ready', expired: 'Expired' }[entry.state];
  }
}
