import type { ApplicationStatus, ReceivedRequest, RequestStatus, SentRequest } from './tutoring';

const TIME = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Africa/Kampala',
});

const LABELS: Record<RequestStatus, string> = {
  open: 'Waiting for an answer',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'No answer',
  cancelled: 'Cancelled',
};

const DECLINE_LABELS: Record<string, string> = {
  busy: 'They are busy at those times.',
  unit: 'They can’t help with this topic.',
  full: 'They have too many students now.',
};

const APPLICATION_LINES: Record<ApplicationStatus, string> = {
  awaiting_files: 'Your documents did not arrive. Apply again to send them.',
  open: 'Our team is checking your documents. This usually takes up to 3 days.',
  approved: 'Approved. Students can find you on the Tutors page.',
  changes_requested: 'Our team needs clearer documents. Apply again with new ones.',
  rejected: 'Your application was not approved.',
};

/** How a request reads on My tutoring, for the student who sent it or the tutor who got it. */
export class RequestCard {
  constructor(
    private readonly request: SentRequest | ReceivedRequest,
    private readonly nowMs: number,
  ) {}

  /** An open request past its 48 hours reads as expired, before the sweeper marks it. */
  get status(): RequestStatus {
    const r = this.request;
    return r.status === 'open' && r.expiresAt.getTime() <= this.nowMs ? 'expired' : r.status;
  }

  get statusLabel(): string {
    return LABELS[this.status];
  }

  get tone(): 'good' | 'waiting' | 'closed' {
    if (this.status === 'accepted') return 'good';
    if (this.status === 'open') return 'waiting';
    return 'closed';
  }

  /** One line about what happens next. */
  get detail(): string {
    const r = this.request;
    const sent = 'tutor' in r;
    switch (this.status) {
      case 'open':
        return sent
          ? `They have until ${TIME.format(r.expiresAt)} to answer.`
          : `Answer by ${TIME.format(r.expiresAt)}, or it expires.`;
      case 'accepted':
        return sent
          ? 'Message them to agree the time and the fee.'
          : 'They have your contact and will message you.';
      case 'declined':
        return sent
          ? (DECLINE_LABELS[r.declineReason ?? ''] ?? 'They can’t take this request.')
          : 'You declined this request.';
      case 'expired':
        return sent
          ? 'No answer in 48 hours, so the request closed. Try another tutor.'
          : 'You did not answer in 48 hours, so it closed.';
      case 'cancelled':
        return sent ? 'You cancelled this request.' : 'The student cancelled this request.';
    }
  }

  static applicationLine(status: ApplicationStatus): string {
    return APPLICATION_LINES[status];
  }
}
