import type {
  BadgeKind,
  SpendOffer,
  SpendOption,
  SpendResult,
  PointsEntry,
  PointsState,
  RewardsResult,
  RewardsSource,
  RewardsSummary,
} from './rewards';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const STATES: readonly PointsState[] = ['pending', 'available', 'expired'];
const BADGE_KINDS: readonly BadgeKind[] = [
  'helper',
  'note_taker',
  'founding_contributor',
  'class_builder',
];
const OPTIONS: readonly SpendOption[] = ['day', 'week', 'month'];

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const date = (v: unknown): Date | null => {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** One history row from GET /me/points, or null when it is not readable. */
export function pointsEntryFromApi(raw: unknown): PointsEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const earnedAt = date(r.earnedAt);
  const availableAt = date(r.availableAt);
  const expiresAt = date(r.expiresAt);
  if (typeof r.id !== 'string' || !earnedAt || !availableAt || !expiresAt) return null;
  const resource = r.resource as Record<string, unknown> | null | undefined;
  return {
    id: r.id,
    amount: num(r.amount),
    reason: r.reason === 'takedown' || r.reason === 'spend' ? r.reason : 'upload_approved',
    resource:
      resource && typeof resource.id === 'string' && typeof resource.title === 'string'
        ? { id: resource.id, title: resource.title }
        : null,
    earnedAt,
    availableAt,
    expiresAt,
    state: STATES.includes(r.state as PointsState) ? (r.state as PointsState) : 'pending',
    cappedFrom: typeof r.cappedFrom === 'number' ? r.cappedFrom : null,
    proDays: typeof r.proDays === 'number' ? r.proDays : null,
  };
}

/** GET /me/points as the screen's summary. */
export function rewardsFromApi(raw: unknown): RewardsSummary {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const week = (r.week && typeof r.week === 'object' ? r.week : {}) as Record<string, unknown>;
  const history = Array.isArray(r.history) ? r.history : [];
  const badges = Array.isArray(r.badges) ? r.badges : [];
  const offers = Array.isArray(r.offers) ? r.offers : [];
  return {
    available: num(r.available),
    pending: num(r.pending),
    week: { earned: num(week.earned), cap: num(week.cap) },
    offers: offers.flatMap((o: unknown): SpendOffer[] => {
      const x = (o ?? {}) as Record<string, unknown>;
      return OPTIONS.includes(x.option as SpendOption) && num(x.points) > 0 && num(x.days) > 0
        ? [{ option: x.option as SpendOption, days: num(x.days), points: num(x.points) }]
        : [];
    }),
    history: history.map(pointsEntryFromApi).filter((e): e is PointsEntry => e !== null),
    badges: badges.flatMap((b: unknown) => {
      const x = (b ?? {}) as Record<string, unknown>;
      const awardedAt = date(x.awardedAt);
      return BADGE_KINDS.includes(x.badge as BadgeKind) && awardedAt
        ? [{ badge: x.badge as BadgeKind, awardedAt }]
        : [];
    }),
  };
}

/** Points from the API (they belong to the session cookie). */
export class ApiRewardsSource implements RewardsSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async summary(): Promise<RewardsResult> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/points`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (!response.ok) return { ok: false, problem: 'network' };
      return { ok: true, summary: rewardsFromApi(await response.json()) };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async spend(option: SpendOption): Promise<SpendResult> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/points/spend`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ option }),
      });
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 429) return { ok: false, problem: 'too_many' };
      if (response.status === 409) {
        const body = (await response.json().catch(() => ({}))) as { code?: unknown };
        return {
          ok: false,
          problem: body.code === 'OPTION_NOT_OFFERED' ? 'not_offered' : 'not_enough',
        };
      }
      if (!response.ok) return { ok: false, problem: 'network' };
      const r = (await response.json()) as Record<string, unknown>;
      const proUntil = date(r.proUntil);
      if (!proUntil) return { ok: false, problem: 'network' };
      return {
        ok: true,
        points: num(r.points),
        days: num(r.days),
        proUntil,
        available: num(r.available),
      };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
}
