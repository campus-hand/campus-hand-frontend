import type { TeachingMode, TutorKind, TutorProfile, TutorUnit, WeeklyHour } from './tutors';

export type RequestStatus = 'open' | 'accepted' | 'declined' | 'expired' | 'cancelled';

interface RequestBase {
  readonly id: string;
  readonly status: RequestStatus;
  readonly unit: { readonly id: string; readonly code: string; readonly title: string };
  readonly message: string;
  readonly preferredTimes: readonly string[];
  readonly createdAt: Date;
  /** An open request expires then if the tutor does not answer (48 hours). */
  readonly expiresAt: Date;
  readonly declineReason: string | null;
  readonly rating: { readonly stars: number; readonly review: string | null } | null;
}

/** A request the student sent: the tutor's contact shows once they accept. */
export interface SentRequest extends RequestBase {
  readonly tutor: { readonly id: string; readonly name: string };
  readonly contact: { readonly whatsapp: string | null; readonly phone: string | null } | null;
  readonly canRate: boolean;
}

/** A request a tutor received. */
export interface ReceivedRequest extends RequestBase {
  readonly student: { readonly name: string; readonly programme: string | null };
}

/** The tutor's own profile, with what only they see. */
export interface MyTutorProfile extends TutorProfile {
  readonly headline: string | null;
  readonly whatsapp: string | null;
  readonly phone: string | null;
  readonly paused: boolean;
}

export type ApplicationStatus =
  'awaiting_files' | 'open' | 'approved' | 'changes_requested' | 'rejected';

export interface TutorApplication {
  readonly id: string;
  readonly kind: TutorKind;
  readonly status: ApplicationStatus;
  readonly units: readonly (Omit<TutorUnit, 'grade'> & {
    readonly grade: string | null;
    readonly decision: 'pending' | 'approved' | 'declined';
  })[];
  readonly reason: string | null;
  readonly note: string | null;
}

export interface MyTutoring {
  readonly profile: MyTutorProfile | null;
  readonly application: TutorApplication | null;
}

export interface ProfileChanges {
  readonly bio?: string;
  readonly headline?: string | null;
  readonly teachingModes?: readonly TeachingMode[];
  readonly whatsapp?: string | null;
  readonly phone?: string | null;
  readonly weeklyHours?: readonly WeeklyHour[];
  readonly paused?: boolean;
}

export type EvidenceKind = 'results_slip' | 'national_id' | 'qualification';

export interface ApplicationInput {
  readonly kind: TutorKind;
  /** External tutors: "BSc Computer Science, Makerere". */
  readonly headline?: string;
  readonly units: readonly { readonly courseUnitId: string; readonly grade?: string }[];
  readonly files: readonly { readonly kind: EvidenceKind; readonly file: File }[];
}

export interface RequestInput {
  readonly courseUnitId: string;
  readonly message: string;
  readonly preferredTimes: readonly string[];
}

/** Why a tutoring call failed. */
export type TutoringProblem =
  | 'signed_out'
  | 'verify_required'
  | 'confirm_account'
  | 'not_senior'
  | 'place_required'
  | 'not_found'
  | 'not_taking'
  | 'not_for_unit'
  | 'own_profile'
  | 'request_open'
  | 'too_many_open'
  | 'not_open'
  | 'cannot_rate'
  | 'contact_required'
  | 'phone_invalid'
  | 'hours_invalid'
  | 'unit_approved'
  | 'application_waiting'
  | 'grade_required'
  | 'file_type'
  | 'file_too_large'
  | 'upload_failed'
  | 'uploads_off'
  | 'too_many'
  | 'invalid'
  | 'network';

export type TutoringResult<T> = { ok: true; value: T } | { ok: false; problem: TutoringProblem };

/** Tutors and tutoring requests: the API (cookie session) or a preview for this tab. */
export interface TutorSource {
  readonly mode: 'api' | 'preview';
  /** Tutors taking requests at the viewer's university. */
  list(): Promise<TutoringResult<TutorProfile[]>>;
  find(id: string): Promise<TutoringResult<TutorProfile>>;
  /** Verified students only; the tutor has 48 hours to answer. */
  sendRequest(tutorId: string, input: RequestInput): Promise<TutoringResult<SentRequest>>;
  sent(): Promise<TutoringResult<SentRequest[]>>;
  cancel(requestId: string): Promise<TutoringResult<SentRequest>>;
  rate(requestId: string, stars: number, review: string): Promise<TutoringResult<SentRequest>>;
  mine(): Promise<TutoringResult<MyTutoring>>;
  received(): Promise<TutoringResult<ReceivedRequest[]>>;
  accept(requestId: string): Promise<TutoringResult<ReceivedRequest>>;
  decline(requestId: string, reason: string): Promise<TutoringResult<ReceivedRequest>>;
  updateProfile(changes: ProfileChanges): Promise<TutoringResult<MyTutorProfile>>;
  /** Starts the application, sends each document, then hands it to staff. */
  apply(input: ApplicationInput): Promise<TutoringResult<TutorApplication>>;
}

/** What each problem tells the student. */
export const PROBLEM_MESSAGES: Record<TutoringProblem, string> = {
  signed_out: 'Sign in to use tutors.',
  verify_required: 'Verify you are a student first. It takes a minute with your university email.',
  confirm_account: 'Confirm your email or phone first.',
  not_senior: 'Senior students tutor from Year 2.',
  place_required: 'Choose your university and programme first.',
  not_found: 'We could not find that. It may have been removed.',
  not_taking: 'This tutor is not taking requests right now. Try another tutor.',
  not_for_unit: 'This tutor does not tutor that course unit.',
  own_profile: 'That is your own profile.',
  request_open: 'You already have a request waiting with this tutor.',
  too_many_open: 'You have 3 requests waiting. Wait for an answer or cancel one first.',
  not_open: 'This request was already answered.',
  cannot_rate: 'You can rate a tutor once, after they accepted, for 60 days.',
  contact_required: 'Add your WhatsApp or phone number, or pause your profile.',
  phone_invalid: 'Give a Ugandan mobile number, like 0772 123456.',
  hours_invalid: 'Check your weekly hours: each row must end after it starts.',
  unit_approved: 'You already tutor one of these course units.',
  application_waiting: 'Your application is with our team already.',
  grade_required: 'Give your grade for each course unit.',
  file_type: 'Send a photo (JPG or PNG) or a PDF.',
  file_too_large: 'Each document must be 10 MB or smaller.',
  upload_failed: 'A document did not arrive whole. Send it again.',
  uploads_off: 'Sending documents is not available right now. Try again later.',
  too_many: 'Too many tries. Wait a minute and try again.',
  invalid: 'Check what you entered and try again.',
  network: 'That did not go through. Check your connection and try again.',
};

export const DECLINE_REASONS = [
  { key: 'busy', label: 'I am busy those times' },
  { key: 'unit', label: 'I can’t help with this topic' },
  { key: 'full', label: 'I have too many students now' },
  { key: 'other', label: 'Another reason' },
] as const;

/** A course unit of the viewer's programme, to choose on the application. */
export interface ApplyUnit {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly yearOfStudy: number;
}
