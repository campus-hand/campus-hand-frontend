import type { BotCheck } from '@/features/auth/models/bot-check';
import type { Placement } from './placement';

export type UploadKind = 'lecture' | 'daily' | 'paper' | 'tutorial' | 'book' | 'other';

export const UPLOAD_KINDS: { value: UploadKind; label: string }[] = [
  { value: 'lecture', label: 'Lecture notes' },
  { value: 'daily', label: 'Daily notes' },
  { value: 'paper', label: 'Past paper' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'book', label: 'Book' },
  { value: 'other', label: 'Other' },
];

/** Exams a past paper can come from. */
export const EXAM_SITTINGS = ['Final exam', 'Supplementary exam', 'Mid-semester test'] as const;

/** Past papers only from exams already sat: this year and the nine before. */
export function examYears(currentYear: number): number[] {
  return Array.from({ length: 10 }, (_, i) => currentYear - i);
}

/** Where a listed book can be found. */
export type BookPlace = 'library' | 'bookshop' | 'online';

export const BOOK_PLACES: { value: BookPlace; label: string }[] = [
  { value: 'library', label: 'University library' },
  { value: 'bookshop', label: 'Bookshop' },
  { value: 'online', label: 'Online' },
];

export interface BookDetails {
  readonly title: string;
  readonly authors: string;
  /** "2nd, 2011" */
  readonly editionYear: string;
  readonly isbn: string;
  readonly places: readonly BookPlace[];
  /** "Main Library, QA76.73 .G66" */
  readonly shelf: string;
  readonly whyItHelps: string;
}

export const EMPTY_BOOK: BookDetails = {
  title: '',
  authors: '',
  editionYear: '',
  isbn: '',
  places: [],
  shelf: '',
  whyItHelps: '',
};

export interface ChosenFile {
  readonly name: string;
  readonly sizeBytes: number;
  readonly type: string;
}

/** Files we can convert and show (PDF, Word, PowerPoint, photos). */
export const ACCEPTED_FILES = '.pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png';
/** Largest file we accept (owner's decision: 25 MB). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

const ACCEPTED_EXTENSIONS = ACCEPTED_FILES.split(',');

/** "2.4 MB", "820 KB" */
export function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "PDF", "DOCX" … for the file badge. */
export function fileBadge(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1
    ? 'FILE'
    : name
        .slice(dot + 1)
        .toUpperCase()
        .slice(0, 4);
}

/** Why a chosen file can't be used, or null when it can. */
export function fileProblem(file: ChosenFile): string | null {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return 'Choose a PDF, Word or PowerPoint file, or a photo (JPG or PNG).';
  }
  if (file.sizeBytes > MAX_FILE_BYTES) return 'This file is over 25 MB. Choose a smaller file.';
  if (file.sizeBytes === 0) return 'This file is empty.';
  return null;
}

export type UploaderMode = 'member' | 'guest';
export type BookChoice = 'list' | 'share';

/** Everything on the upload form. */
export interface UploadValues {
  readonly file: ChosenFile | null;
  readonly placement: Placement;
  readonly kind: UploadKind | null;
  readonly title: string;
  readonly description: string;
  readonly examYear: string;
  readonly examSitting: string;
  readonly bookChoice: BookChoice;
  readonly book: BookDetails;
  readonly guestName: string;
  readonly guestContact: string;
  readonly rightsConfirmed: boolean;
  /** "Show my name on this upload" (signed-in students only). */
  readonly showName: boolean;
}

/** How "Show my name on this upload" would name the student, and their last choice. */
export interface UploadNameCard {
  /** "Sarah N."; null when the account has no name. */
  readonly name: string | null;
  readonly programme: string | null;
  readonly yearOfStudy: number | null;
  /** The choice on their latest upload, so the box starts as they left it. */
  readonly showName: boolean;
}

export type UploadErrors = Partial<Record<string, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{9,16}$/;

/** True when the upload is a book listed on the reading list (no file). */
export function isReadingListEntry(v: Pick<UploadValues, 'kind' | 'bookChoice'>): boolean {
  return v.kind === 'book' && v.bookChoice === 'list';
}

/**
 * Checks the upload form. Returns field ids mapped to messages, in the order
 * the fields appear, so the first one can take focus.
 */
export function validateUpload(v: UploadValues, mode: UploaderMode): UploadErrors {
  const errors: UploadErrors = {};
  const listing = isReadingListEntry(v);

  if (!listing && !v.file) errors.file = 'Choose the file to upload.';
  if (!listing && v.file) {
    const problem = fileProblem(v.file);
    if (problem) errors.file = problem;
  }
  const p = v.placement;
  if (!p.institutionSlug) errors.institution = 'Choose the university.';
  if (!p.programmeId) errors.programme = 'Choose the course (programme).';
  if (p.year === null) errors.year = 'Choose the year.';
  if (p.semester === null) errors.semester = 'Choose the semester.';
  if (!p.courseUnitId) errors.courseUnit = 'Choose the course unit.';
  if (!v.kind) errors.kind = 'Choose what it is.';

  if (v.kind === 'paper') {
    if (!v.examYear) errors.examYear = 'Choose the exam year.';
    if (!v.examSitting) errors.examSitting = 'Choose the exam.';
  }

  if (listing) {
    if (v.book.title.trim().length < 2) errors.bookTitle = 'Enter the book title.';
    if (v.book.authors.trim().length < 2) errors.bookAuthors = 'Enter the author or authors.';
    if (!v.book.editionYear.trim()) errors.bookEdition = 'Enter the edition and year.';
    if (v.book.isbn.trim() && !/^[\d-]{10,17}X?$/i.test(v.book.isbn.replace(/\s/g, ''))) {
      errors.bookIsbn = 'An ISBN has 10 or 13 digits.';
    }
    if (v.book.places.length === 0) errors.bookPlaces = 'Choose where students can find it.';
  } else {
    const title = v.title.trim();
    if (title.length < 3) errors.title = 'Give it a title students will recognise.';
    else if (title.length > 120) errors.title = 'Keep the title under 120 characters.';
    if (!v.rightsConfirmed) {
      errors.rights =
        mode === 'guest'
          ? 'Confirm you have the right to share this file.'
          : 'Confirm these are your notes or that you may share them.';
    }
  }
  if (v.description.length > 500) errors.description = 'Keep the description under 500 characters.';

  if (mode === 'guest') {
    const contact = v.guestContact.trim();
    if (contact && !EMAIL.test(contact) && !PHONE.test(contact)) {
      errors.guestContact = 'Enter an email or a phone number, or leave it empty.';
    }
  }
  return errors;
}

/**
 * Points are not promised during the beta (content upload decisions, Dec
 * 2026): they arrive before launch and count uploads from now on.
 */
export const TRACKING_NOTE =
  'Every upload shows under Your uploads, with what the moderator decided.';

/** Where an upload is, as Your uploads shows it. */
export type UploadStatus =
  'live' | 'review' | 'changes' | 'rejected' | 'removed' | 'refused' | 'sending' | 'expired';

export interface MyUpload {
  readonly id: string;
  readonly title: string;
  /** "CSC 2100, 214 views", "CSC 2104, sent yesterday" */
  readonly detail: string;
  readonly status: UploadStatus;
  /** Shown when a moderator asked for changes. */
  readonly moderatorNote?: string;
  /** A rejection or removal the uploader can still appeal (once, within 30 days). */
  readonly canAppeal?: boolean;
  /** The appeal sent for this upload's last decision, with the answer once there is one. */
  readonly appeal?: UploadAppeal;
}

/** An appeal of a rejection or removal: open, or answered (and final). */
export interface UploadAppeal {
  readonly status: 'open' | 'reversed' | 'kept';
  /** The answer, which the uploader reads. */
  readonly note?: string;
}

export type AppealResult =
  | { ok: true }
  | { ok: false; problem: 'already' | 'closed' | 'not_found' | 'signed_out' | 'network' };

/** What the uploader writes when they appeal: 10 to 1000 characters. */
export class AppealDraft {
  static readonly MIN = 10;
  static readonly MAX = 1000;

  constructor(readonly text: string) {}

  get message(): string {
    return this.text.trim();
  }

  /** Why it can't be sent yet, or null when it can. */
  get problem(): string | null {
    if (this.message.length < AppealDraft.MIN) {
      return 'Say in a sentence or two why the decision should change.';
    }
    if (this.message.length > AppealDraft.MAX) {
      return `Keep it under ${AppealDraft.MAX} characters.`;
    }
    return null;
  }
}

/** What a visitor's device keeps so their uploads can move into an account later. */
export interface DeviceClaim {
  /** Secret, sent back with later uploads and after sign-up. */
  readonly token: string;
  /** "K7QM-3XPA": typed on another device to claim the uploads there. */
  readonly code: string;
}

/** Why sending stopped; the form explains each one. */
export type SendProblem =
  | 'invalid'
  | 'bot_check'
  | 'signed_out'
  | 'uploads_off'
  | 'storage'
  | 'file_mismatch'
  | 'expired'
  | 'too_many'
  | 'network';

export type SendResult =
  | {
      readonly ok: true;
      /** "UP-3F9A1C2B", for the success screen. */
      readonly reference: string;
      /** Visitors: the code to show (new or this device's existing one). */
      readonly claimCode: string | null;
    }
  | {
      readonly ok: false;
      readonly problem: SendProblem;
      /** Per-field messages from the API, keyed like the form's errors. */
      readonly fieldErrors?: UploadErrors;
    };

export type ClaimResult =
  | { readonly ok: true; readonly claimed: number }
  | { readonly ok: false; readonly problem: 'not_found' | 'signed_out' | 'too_many' | 'network' };

export interface UploadSource {
  readonly mode: 'api' | 'preview';
  /** Visitors' uploads wait for this bot check's token (none in the preview). */
  readonly botCheck?: BotCheck;
  /**
   * Sends the details, then the file (reporting progress from 0 to 1), then
   * says it is done. A book for the reading list has no file.
   */
  send(
    values: UploadValues,
    mode: UploaderMode,
    file: Blob | null,
    onProgress: (share: number) => void,
  ): Promise<SendResult>;
  /** The signed-in student's uploads, newest first; null when signed out. */
  myUploads(): Promise<MyUpload[] | null>;
  /** Moves visitor uploads into the signed-in account, by this device's token or a typed code. */
  claim(by: { token?: string; code?: string }): Promise<ClaimResult>;
  /** Appeals the last decision on one of your uploads, once. */
  appeal(uploadId: string, message: string): Promise<AppealResult>;
  /** For "Show my name on this upload"; null when signed out or it cannot be loaded. */
  nameCard(): Promise<UploadNameCard | null>;
}

/** "K7QM-3XPA" from whatever was typed; null when it can't be a code. */
export function claimCodeFrom(typed: string): string | null {
  const v = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return v.length === 8 ? `${v.slice(0, 4)}-${v.slice(4)}` : null;
}
