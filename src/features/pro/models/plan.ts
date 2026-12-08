import { PLAN_CONTENT } from '../content/plans';

export type PlanId = 'week' | 'month' | 'semester';

/** "UGX 1,500" */
export function ugx(amount: number): string {
  return `UGX ${Math.round(amount).toLocaleString('en-US')}`;
}

/** One way to buy Pro: a length of time for a price, paid up front. */
export class Plan {
  constructor(
    readonly id: PlanId,
    readonly label: string,
    readonly days: number,
    readonly priceUgx: number,
    private readonly note: string | null,
    /** A card can renew it by itself; otherwise it is paid once. */
    readonly cardRenews = false,
  ) {}

  /** The API's code for it: "pro-week", "pro-month", "pro-semester". */
  get apiCode(): string {
    return `pro-${this.id}`;
  }

  get priceLabel(): string {
    return ugx(this.priceUgx);
  }

  /** "About UGX 375 a week", rounded to the nearest 5 shillings. */
  get perWeekLabel(): string {
    return `About ${ugx(Math.round((this.priceUgx * 7) / this.days / 5) * 5)} a week`;
  }

  /** The line under the plan's name. */
  get detail(): string {
    if (this.note) return this.note;
    const months = Math.round(this.days / 30);
    return months > 1
      ? `${months} months, ${this.perWeekLabel.replace(/^About/, 'about')}`
      : this.perWeekLabel;
  }

  /** "week", "month", "semester": how often a card renews. */
  get period(): string {
    return this.id;
  }

  /** "Pro, 1 month" */
  get title(): string {
    return `Pro, ${this.label.toLowerCase()}`;
  }

  /** When Pro bought now would end (or a card would next be charged). */
  endsAfter(now: Date): Date {
    return new Date(now.getTime() + this.days * 24 * 60 * 60 * 1000);
  }
}

/** The plans on sale, from the plans content file. */
export class PlanCatalog {
  readonly plans: readonly Plan[];

  constructor(content = PLAN_CONTENT) {
    this.plans = content.map(
      (p) => new Plan(p.id, p.label, p.days, p.priceUgx, p.note, p.cardRenews),
    );
  }

  /** The plan for a ?plan= value; 1 month when missing or unknown. */
  find(id: string | undefined): Plan {
    return this.plans.find((p) => p.id === id) ?? this.plans.find((p) => p.id === 'month')!;
  }

  /** The plan for an API code ("pro-week"); null when it isn't one of ours. */
  fromApiCode(code: string): Plan | null {
    return this.plans.find((p) => p.apiCode === code) ?? null;
  }
}

/** "27 Nov" (in Kampala). */
export function shortDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Africa/Kampala',
  });
}
