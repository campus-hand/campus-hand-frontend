/** Words for the Invite friends screen. Kept apart from the types so the welcome page stays small. */
import type { FriendStatus, InviteSummary, JoinProblem } from './invite';

/** TODO(content): status words (the design says "Verified"; friends count once they confirm an email or phone until the student check exists). */
export const FRIEND_STATUS: Record<FriendStatus, { label: string; tag: string }> = {
  counted: { label: 'Counts', tag: 'tag-daily' },
  held: { label: 'Being checked', tag: 'tag-paper' },
  joined: { label: 'Not confirmed yet', tag: 'bg-surface text-ink-2' },
  rejected: { label: 'Did not count', tag: 'bg-surface text-mute' },
};

export const JOIN_PROBLEM: Record<JoinProblem, string> = {
  not_found: 'We could not find that code. Check it and try again.',
  own_code: 'That is your own code. Share it with your coursemates instead.',
  already_invited: 'This account has already used an invite.',
  too_old: 'Invites are for new accounts only.',
  signed_out: 'Log in again, then try once more.',
  too_many: 'Too many tries. Wait a minute, then try again.',
  network: 'We could not reach Campus Hand. Check your connection and try again.',
};

/** Words and progress for the Invite friends screen, worked out from what the API sent. */
export class InviteView {
  constructor(private readonly summary: InviteSummary) {}

  /** "1 day", "2 days" */
  static days(n: number): string {
    return `${n} ${n === 1 ? 'day' : 'days'}`;
  }

  /** "1 week", "2 weeks" */
  static weeks(n: number): string {
    return `${n} ${n === 1 ? 'week' : 'weeks'}`;
  }

  /** "1 week of Pro", "1 month of Pro", "10 days of Pro" */
  static proLength(days: number): string {
    if (days === 7) return '1 week of Pro';
    if (days === 30 || days === 31) return '1 month of Pro';
    return `${InviteView.days(days)} of Pro`;
  }

  /** "1 coursemate", "2 coursemates" */
  static coursemates(n: number): string {
    return `${n} ${n === 1 ? 'coursemate' : 'coursemates'}`;
  }

  get paused(): boolean {
    return this.summary.rules === null;
  }

  /** Friends counted toward the next free week (0 up to one less than the goal). */
  get towardWeek(): number {
    const per = this.summary.rules?.friendsPerWeek ?? 0;
    return per > 0 ? this.summary.counted % per : 0;
  }

  /** One tick per friend a free week needs; the first ones are filled. */
  get weekTicks(): boolean[] {
    const per = this.summary.rules?.friendsPerWeek ?? 0;
    return Array.from({ length: per }, (_, i) => i < this.towardWeek);
  }

  /** "2 more coursemates and you get another week of Pro." */
  get nextWeekLine(): string {
    const rules = this.summary.rules;
    if (!rules) return 'Rewards for invites are paused right now. Your friends still count.';
    const n = this.summary.toNextWeek;
    const more = `${n} more ${n === 1 ? 'coursemate' : 'coursemates'}`;
    const reward = InviteView.proLength(rules.weekDays);
    return this.summary.weeksEarned > 0
      ? `${more} and you get another ${reward.replace(/^1 /, '')}.`
      : `${more} and you get ${reward}.`;
  }

  /** "2 weeks earned" */
  get weeksLine(): string {
    return `${InviteView.weeks(this.summary.weeksEarned)} earned`;
  }

  /** Counted friends toward Class builder, capped at the goal. */
  get classBuilderCount(): number {
    const goal = this.summary.rules?.classBuilderFriends ?? 0;
    return Math.min(this.summary.counted, goal);
  }

  /** "Class builder: 13 of 20" */
  get classBuilderTitle(): string {
    const goal = this.summary.rules?.classBuilderFriends ?? 0;
    return `Class builder: ${this.classBuilderCount} of ${goal}`;
  }

  /** "7 more for 1 month of Pro and the badge" */
  get classBuilderLine(): string {
    const rules = this.summary.rules;
    if (!rules) return '';
    if (this.summary.classBuilder) return 'Done: you earned the month of Pro and the badge.';
    const more = Math.max(0, rules.classBuilderFriends - this.summary.counted);
    return `${more} more for ${InviteView.proLength(rules.classBuilderDays)} and the badge`;
  }

  /** "Being checked: 1" style note, or null when nothing waits. */
  get waitingLine(): string | null {
    const parts: string[] = [];
    if (this.summary.waiting > 0) {
      parts.push(`${this.summary.waiting} not confirmed yet`);
    }
    if (this.summary.held > 0) {
      parts.push(`${this.summary.held} being checked`);
    }
    return parts.length ? `Also: ${parts.join(', ')}.` : null;
  }
}

/** The SMS length most phones send as one message. */
export const SMS_LIMIT = 160;

/**
 * The message friends get, with the invite link at the end. The student can
 * change the words; the link is always added.
 */
export class InviteMessage {
  /** TODO(content): the default words (the design names a course unit; we do not know it here). */
  static readonly DEFAULT =
    'I use Campus Hand for past papers and notes. It’s free for students. Join with my link:';

  constructor(
    readonly words: string,
    readonly link: string,
  ) {}

  get text(): string {
    const words = this.words.trim();
    return words ? `${words} ${this.link}` : this.link;
  }

  get length(): number {
    return this.text.length;
  }

  /** "121 of 160 for SMS" */
  get smsLine(): string {
    return `${this.length} of ${SMS_LIMIT} for SMS`;
  }

  get tooLongForSms(): boolean {
    return this.length > SMS_LIMIT;
  }

  whatsapp(): string {
    return `https://wa.me/?text=${encodeURIComponent(this.text)}`;
  }

  sms(): string {
    return `sms:?&body=${encodeURIComponent(this.text)}`;
  }

  x(): string {
    return `https://x.com/intent/post?text=${encodeURIComponent(this.words.trim())}&url=${encodeURIComponent(this.link)}`;
  }

  /** The invite link for a code, on the site's own address. */
  static linkFor(code: string, siteUrl: string | undefined): string {
    const base = (siteUrl ?? 'https://campushand.com').replace(/\/+$/, '');
    return `${base}/i/${encodeURIComponent(code)}`;
  }

  /** The link without "https://", as the screen shows it. */
  static shown(link: string): string {
    return link.replace(/^https?:\/\//, '');
  }
}
