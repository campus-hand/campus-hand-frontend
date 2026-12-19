/**
 * Invite friends, as the Invite friends screen and the invited friend's
 * welcome page show it. Every number (friends per free week, the friend's
 * days, the Class builder goal) comes from the API: the rules live in the
 * backend, never in this public code.
 */

export type FriendStatus = 'joined' | 'counted' | 'held' | 'rejected';

export interface InviteRules {
  readonly friendsPerWeek: number;
  readonly weekDays: number;
  readonly friendDays: number;
  readonly classBuilderFriends: number;
  readonly classBuilderDays: number;
}

export interface InvitedFriend {
  readonly firstName: string;
  readonly status: FriendStatus;
  readonly joinedAt: Date;
}

export interface InviteSummary {
  readonly code: string;
  /** Friends who confirmed and count. */
  readonly counted: number;
  /** Confirmed, being checked. */
  readonly held: number;
  /** Joined, not confirmed yet. */
  readonly waiting: number;
  readonly weeksEarned: number;
  readonly classBuilder: boolean;
  /** Friends still needed for the next free week. */
  readonly toNextWeek: number;
  /** Null while the rewards are paused (a setting is missing). */
  readonly rules: InviteRules | null;
  /** Newest first. */
  readonly friends: readonly InvitedFriend[];
  readonly invitedBy: { readonly firstName: string } | null;
  /** Whether this account can still use a friend's code. */
  readonly canJoin: boolean;
}

export type InviteResult =
  { ok: true; summary: InviteSummary } | { ok: false; problem: 'signed_out' | 'network' };

export type JoinProblem =
  'not_found' | 'own_code' | 'already_invited' | 'too_old' | 'signed_out' | 'too_many' | 'network';

export type JoinResult = { ok: true; status: FriendStatus } | { ok: false; problem: JoinProblem };

export type InviterResult =
  { ok: true; firstName: string } | { ok: false; problem: 'not_found' | 'network' };

export interface InviteSource {
  readonly mode: 'api' | 'preview';
  summary(): Promise<InviteResult>;
  /** A new account uses a friend's code. */
  join(code: string): Promise<JoinResult>;
  /** Who an invite link is from (first name only). */
  inviter(code: string): Promise<InviterResult>;
}

/** Codes are typed by hand: ignore case, spaces and dashes. */
export function normaliseCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '');
}

/** Codes are short letters and digits; anything else is not worth asking about. */
export function looksLikeCode(code: string): boolean {
  return /^[A-Z0-9]{4,20}$/.test(normaliseCode(code));
}
