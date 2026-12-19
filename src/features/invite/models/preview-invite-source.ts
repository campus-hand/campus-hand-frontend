import type {
  FriendStatus,
  InviteResult,
  InviteSource,
  InviteSummary,
  InviterResult,
  JoinResult,
} from './invite';
import { normaliseCode } from './invite';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The preview student's own code. */
export const PREVIEW_CODE = 'K7MZ4QPA';

/**
 * Made-up invites for the preview (no API): three friends toward the next
 * week, one being checked, one not confirmed yet. Any other code of letters
 * and digits works as a friend's code, except codes starting with NOPE.
 */
export class PreviewInviteSource implements InviteSource {
  readonly mode = 'preview' as const;
  private invitedBy: string | null = null;

  constructor(private readonly now: () => Date = () => new Date()) {}

  async summary(): Promise<InviteResult> {
    const at = (daysAgo: number) => new Date(this.now().getTime() - daysAgo * DAY_MS);
    const friends: { firstName: string; status: FriendStatus; joinedAt: Date }[] = [
      { firstName: 'Joan', status: 'counted', joinedAt: at(0) },
      { firstName: 'Brian', status: 'counted', joinedAt: at(0) },
      { firstName: 'Ivan', status: 'joined', joinedAt: at(1) },
      { firstName: 'Grace', status: 'counted', joinedAt: at(3) },
      { firstName: 'Daniel', status: 'held', joinedAt: at(4) },
    ];
    const summary: InviteSummary = {
      code: PREVIEW_CODE,
      counted: 3,
      held: 1,
      waiting: 1,
      weeksEarned: 0,
      classBuilder: false,
      toNextWeek: 2,
      rules: {
        friendsPerWeek: 5,
        weekDays: 7,
        friendDays: 2,
        classBuilderFriends: 20,
        classBuilderDays: 30,
      },
      friends,
      invitedBy: this.invitedBy ? { firstName: this.invitedBy } : null,
      canJoin: this.invitedBy === null,
    };
    return { ok: true, summary };
  }

  async join(code: string): Promise<JoinResult> {
    const clean = normaliseCode(code);
    const found = await this.inviter(clean);
    if (!found.ok) return { ok: false, problem: 'not_found' };
    if (clean === PREVIEW_CODE) return { ok: false, problem: 'own_code' };
    if (this.invitedBy) return { ok: false, problem: 'already_invited' };
    this.invitedBy = found.firstName;
    return { ok: true, status: 'counted' };
  }

  async inviter(code: string): Promise<InviterResult> {
    const clean = normaliseCode(code);
    if (!/^[A-Z0-9]{4,20}$/.test(clean) || clean.startsWith('NOPE')) {
      return { ok: false, problem: 'not_found' };
    }
    return { ok: true, firstName: clean === PREVIEW_CODE ? 'Nakato' : 'Sarah' };
  }
}
