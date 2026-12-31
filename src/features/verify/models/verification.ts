import { OtpCode } from '@/features/auth/models/otp-code';
import type { IdCheck, IdPhotoInput } from './student-id';

/** Whether the student is verified, any code waiting, and what their institution accepts. */
export interface VerificationStatus {
  verified: {
    /** university_email, student_id or admission_letter */
    method: string;
    email: string | null;
    verifiedAt: Date;
    /** When it lapses (an admission letter); null: it does not. */
    expiresAt: Date | null;
  } | null;
  pending: { email: string; expiresAt: Date; resendAt: Date; attemptsLeft: number } | null;
  /** From the student's place; null until they pick one. */
  institution: { id: string; name: string; shortName: string; emailDomains: string[] } | null;
  /** The latest student ID or admission letter photo check; null if none. */
  idCheck: IdCheck | null;
}

/** Verified with an admission letter that lapses: they can still add a student ID. */
export function needsStudentId(status: VerificationStatus): boolean {
  return status.verified?.method === 'admission_letter' && status.verified.expiresAt !== null;
}

export type VerifyProblem =
  | 'signed_out'
  | 'network'
  | 'too_many'
  | 'place_required'
  | 'already_verified'
  | 'email_domain'
  | 'resend_too_soon'
  | 'no_code'
  | 'code_expired'
  | 'wrong_code'
  | 'too_many_attempts'
  | 'place_changed'
  | 'email_in_use'
  | 'reg_number_in_use'
  | 'check_waiting'
  | 'photo_type'
  | 'photo_too_large'
  | 'photo_refused'
  | 'upload_failed'
  | 'uploads_off';

export type VerifyResult =
  | { ok: true; status: VerificationStatus }
  | {
      ok: false;
      problem: VerifyProblem;
      /** email_domain: the domains the institution accepts. */
      domains?: string[];
      /** resend_too_soon: when a new code can be sent. */
      resendAt?: Date;
      /** wrong_code: tries left. */
      attemptsLeft?: number;
    };

/** Where verification lives: the API (cookie session) or a preview for this tab. */
export interface VerifySource {
  readonly mode: 'api' | 'preview';
  status(): Promise<VerifyResult>;
  /** Sends a 6-digit code to the university email. */
  sendCode(email: string): Promise<VerifyResult>;
  confirm(code: string): Promise<VerifyResult>;
  /**
   * Sends a photo of a student ID or admission letter to a moderator:
   * starts the check, uploads the photo (reporting 0 to 1), then finishes it.
   */
  sendIdPhoto(input: IdPhotoInput, onProgress: (share: number) => void): Promise<VerifyResult>;
}

/** The university email rules the API applies, so the screen can say so before sending. */
export class UniversityEmail {
  /** "S.Nakato@Students.MAK.ac.ug " -> "s.nakato@students.mak.ac.ug" */
  static normalise(email: string): string {
    return email.trim().toLowerCase();
  }

  static looksLikeEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(UniversityEmail.normalise(email));
  }

  /** Exactly on one of the domains (a lookalike such as evil-students.mak.ac.ug is not). */
  static onDomain(email: string, domains: readonly string[]): boolean {
    const domain = UniversityEmail.normalise(email).split('@').at(-1) ?? '';
    return domains.some((d) => d.toLowerCase() === domain);
  }

  /** "@students.mak.ac.ug" or "@a.ac.ug or @b.ac.ug" */
  static domainsLabel(domains: readonly string[]): string {
    return domains.map((d) => `@${d}`).join(' or ');
  }
}

/** Checks the email field before sending; null when it can be sent. */
export function emailFieldError(email: string, domains: readonly string[]): string | null {
  if (!email.trim()) return 'Enter your university email.';
  if (!UniversityEmail.looksLikeEmail(email)) return 'Enter a full email address.';
  if (!UniversityEmail.onDomain(email, domains)) {
    return `Use your university email, ending in ${UniversityEmail.domainsLabel(domains)}.`;
  }
  return null;
}

/** Checks the code field before confirming; null when it can be sent. */
export function codeFieldError(code: string): string | null {
  if (!code) return 'Enter the 6-digit code from the email.';
  if (!OtpCode.isComplete(code)) return 'The code has 6 digits.';
  return null;
}

/** What the screen says for each problem. TODO(content): owner to approve. */
export function verifyProblemMessage(result: Extract<VerifyResult, { ok: false }>): string {
  switch (result.problem) {
    case 'signed_out':
      return 'Log in again to verify.';
    case 'too_many':
      return 'Too many tries. Wait a few minutes and try again.';
    case 'place_required':
      return 'Pick your university and programme first.';
    case 'already_verified':
      return 'You are already verified.';
    case 'email_domain':
      return result.domains && result.domains.length > 0
        ? `Use your university email, ending in ${UniversityEmail.domainsLabel(result.domains)}.`
        : 'Your university has no email we can check yet. Use your student ID instead.';
    case 'resend_too_soon':
      return 'Wait a moment before asking for another code.';
    case 'no_code':
      return 'Ask for a code first.';
    case 'code_expired':
      return 'That code has expired. Send a new one.';
    case 'wrong_code':
      return result.attemptsLeft === 1
        ? 'That code is not right. You have 1 try left.'
        : `That code is not right. You have ${result.attemptsLeft ?? 'a few'} tries left.`;
    case 'too_many_attempts':
      return 'Too many wrong codes. Send a new one.';
    case 'place_changed':
      return 'Your university changed after the code was sent. Send a new one.';
    case 'email_in_use':
      return 'This university email already verified another account. Write to support@campushand.com if that was not you.';
    case 'reg_number_in_use':
      return 'This registration number is already in use. Contact support.';
    case 'check_waiting':
      return 'A moderator is already checking your photo.';
    case 'photo_type':
      return 'Use a JPG or PNG photo.';
    case 'photo_too_large':
      return 'The photo must be 10 MB or smaller.';
    case 'photo_refused':
      return 'That photo could not be read. Take a new photo and try again.';
    case 'upload_failed':
      return 'The photo did not finish sending. Check your connection and try again.';
    case 'uploads_off':
      return 'Photos cannot be sent right now. Try again later.';
    default:
      return 'We could not reach Campus Hand. Check your connection and try again.';
  }
}

/** Problems that belong under the code field, rather than above the form. */
export const CODE_PROBLEMS: ReadonlySet<VerifyProblem> = new Set([
  'wrong_code',
  'code_expired',
  'too_many_attempts',
  'no_code',
]);
