import type {
  FriendStatus,
  InviteResult,
  InviteRules,
  InviteSource,
  InviteSummary,
  InvitedFriend,
  InviterResult,
  JoinProblem,
  JoinResult,
} from './invite';
import { normaliseCode } from './invite';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const STATUSES: readonly FriendStatus[] = ['joined', 'counted', 'held', 'rejected'];

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const status = (v: unknown): FriendStatus =>
  STATUSES.includes(v as FriendStatus) ? (v as FriendStatus) : 'joined';

function rulesFromApi(raw: unknown): InviteRules | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rules = {
    friendsPerWeek: num(r.friendsPerWeek),
    weekDays: num(r.weekDays),
    friendDays: num(r.friendDays),
    classBuilderFriends: num(r.classBuilderFriends),
    classBuilderDays: num(r.classBuilderDays),
  };
  return rules.friendsPerWeek > 0 ? rules : null;
}

/** GET /me/invite as the screen's summary. */
export function inviteFromApi(raw: unknown): InviteSummary {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const friends = Array.isArray(r.friends) ? r.friends : [];
  const invitedBy = r.invitedBy as Record<string, unknown> | null | undefined;
  return {
    code: typeof r.code === 'string' ? r.code : '',
    counted: num(r.counted),
    held: num(r.held),
    waiting: num(r.waiting),
    weeksEarned: num(r.weeksEarned),
    classBuilder: r.classBuilder === true,
    toNextWeek: num(r.toNextWeek),
    rules: rulesFromApi(r.rules),
    friends: friends.flatMap((f: unknown): InvitedFriend[] => {
      const x = (f ?? {}) as Record<string, unknown>;
      const joinedAt = typeof x.joinedAt === 'string' ? new Date(x.joinedAt) : null;
      return typeof x.firstName === 'string' && joinedAt && !Number.isNaN(joinedAt.getTime())
        ? [{ firstName: x.firstName, status: status(x.status), joinedAt }]
        : [];
    }),
    invitedBy:
      invitedBy && typeof invitedBy.firstName === 'string'
        ? { firstName: invitedBy.firstName }
        : null,
    canJoin: r.canJoin === true,
  };
}

const JOIN_CODES: Record<string, JoinProblem> = {
  CODE_NOT_FOUND: 'not_found',
  OWN_CODE: 'own_code',
  ALREADY_INVITED: 'already_invited',
  ACCOUNT_TOO_OLD: 'too_old',
};

/** Invites from the API (they belong to the session cookie). */
export class ApiInviteSource implements InviteSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async summary(): Promise<InviteResult> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/invite`, {
        method: 'GET',
        credentials: 'include',
        headers: { accept: 'application/json' },
      });
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (!response.ok) return { ok: false, problem: 'network' };
      return { ok: true, summary: inviteFromApi(await response.json()) };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async join(code: string): Promise<JoinResult> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/invite/join`, {
        method: 'POST',
        credentials: 'include',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ code: normaliseCode(code) }),
      });
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 429) return { ok: false, problem: 'too_many' };
      if (response.status === 400) return { ok: false, problem: 'not_found' };
      if (response.status === 404 || response.status === 409) {
        const body = (await response.json().catch(() => ({}))) as { code?: string };
        return {
          ok: false,
          problem:
            JOIN_CODES[body.code ?? ''] ?? (response.status === 404 ? 'not_found' : 'network'),
        };
      }
      if (!response.ok) return { ok: false, problem: 'network' };
      const body = (await response.json()) as { status?: unknown };
      return { ok: true, status: status(body.status) };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async inviter(code: string): Promise<InviterResult> {
    const clean = normaliseCode(code);
    if (!clean) return { ok: false, problem: 'not_found' };
    try {
      const response = await this.fetcher(`${this.apiUrl}/invites/${encodeURIComponent(clean)}`, {
        method: 'GET',
        headers: { accept: 'application/json' },
      });
      if (response.status === 404) return { ok: false, problem: 'not_found' };
      if (!response.ok) return { ok: false, problem: 'network' };
      const body = (await response.json()) as { firstName?: unknown };
      return typeof body.firstName === 'string' && body.firstName
        ? { ok: true, firstName: body.firstName }
        : { ok: false, problem: 'not_found' };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
}
