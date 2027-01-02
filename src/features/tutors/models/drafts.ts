import type { ApplicationInput, EvidenceKind, RequestInput } from './tutoring';
import type { TutorKind } from './tutors';

/** What a student writes to a tutor: the course unit, a message and 1 to 3 times. */
export class RequestDraft {
  static readonly MESSAGE_MIN = 10;
  static readonly MESSAGE_MAX = 500;
  static readonly MAX_TIMES = 3;
  static readonly TIME_MAX = 60;

  constructor(
    readonly courseUnitId: string,
    readonly message: string,
    readonly times: readonly string[],
  ) {}

  static start(courseUnitId: string): RequestDraft {
    return new RequestDraft(courseUnitId, '', ['']);
  }

  withUnit(courseUnitId: string) {
    return new RequestDraft(courseUnitId, this.message, this.times);
  }

  withMessage(message: string) {
    return new RequestDraft(this.courseUnitId, message, this.times);
  }

  withTime(index: number, time: string) {
    return new RequestDraft(
      this.courseUnitId,
      this.message,
      this.times.map((t, i) => (i === index ? time : t)),
    );
  }

  get canAddTime(): boolean {
    return this.times.length < RequestDraft.MAX_TIMES;
  }

  addTime() {
    return this.canAddTime
      ? new RequestDraft(this.courseUnitId, this.message, [...this.times, ''])
      : this;
  }

  removeTime(index: number) {
    const times = this.times.filter((_, i) => i !== index);
    return new RequestDraft(this.courseUnitId, this.message, times.length ? times : ['']);
  }

  /** Field errors, keyed by field; empty when it can be sent. */
  errors(): { unit?: string; message?: string; times?: string } {
    const errors: { unit?: string; message?: string; times?: string } = {};
    if (!this.courseUnitId) errors.unit = 'Choose the course unit.';
    const length = this.message.trim().length;
    if (length < RequestDraft.MESSAGE_MIN) {
      errors.message = 'Say what you need help with, in a sentence or two.';
    } else if (length > RequestDraft.MESSAGE_MAX) {
      errors.message = `Keep it under ${RequestDraft.MESSAGE_MAX} characters.`;
    }
    const times = this.times.map((t) => t.trim()).filter(Boolean);
    if (times.length === 0) errors.times = 'Give at least one time that suits you.';
    else if (times.some((t) => t.length > RequestDraft.TIME_MAX)) {
      errors.times = `Keep each time under ${RequestDraft.TIME_MAX} characters.`;
    }
    return errors;
  }

  input(): RequestInput {
    return {
      courseUnitId: this.courseUnitId,
      message: this.message.trim(),
      preferredTimes: this.times.map((t) => t.trim()).filter(Boolean),
    };
  }
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const DOCUMENT_TYPES = /\.(pdf|jpe?g|png)$/i;

/** The documents each kind of tutor sends. */
export const EVIDENCE: Record<TutorKind, { kind: EvidenceKind; label: string }[]> = {
  student: [{ kind: 'results_slip', label: 'Results slip' }],
  external: [
    { kind: 'national_id', label: 'National ID' },
    { kind: 'qualification', label: 'Degree or diploma' },
  ],
};

export const MAX_APPLICATION_UNITS = 8;

/** An application to tutor: who you are, the course units (with grades) and the documents. */
export class ApplicationDraft {
  constructor(
    readonly kind: TutorKind,
    readonly headline: string,
    /** Course unit id -> grade ("" for external tutors). */
    readonly units: ReadonlyMap<string, string>,
    readonly files: Readonly<Partial<Record<EvidenceKind, File>>>,
  ) {}

  static start(kind: TutorKind): ApplicationDraft {
    return new ApplicationDraft(kind, '', new Map(), {});
  }

  withKind(kind: TutorKind) {
    return new ApplicationDraft(kind, this.headline, this.units, {});
  }

  withHeadline(headline: string) {
    return new ApplicationDraft(this.kind, headline, this.units, this.files);
  }

  toggleUnit(id: string) {
    const units = new Map(this.units);
    if (units.has(id)) units.delete(id);
    else if (units.size < MAX_APPLICATION_UNITS) units.set(id, '');
    return new ApplicationDraft(this.kind, this.headline, units, this.files);
  }

  withGrade(id: string, grade: string) {
    const units = new Map(this.units);
    if (units.has(id)) units.set(id, grade);
    return new ApplicationDraft(this.kind, this.headline, units, this.files);
  }

  withFile(kind: EvidenceKind, file: File | null) {
    const files = { ...this.files };
    if (file) files[kind] = file;
    else delete files[kind];
    return new ApplicationDraft(this.kind, this.headline, this.units, files);
  }

  /** What is wrong with a document, or null. */
  static fileProblem(file: File): string | null {
    if (!DOCUMENT_TYPES.test(file.name)) return 'Send a photo (JPG or PNG) or a PDF.';
    if (file.size > MAX_DOCUMENT_BYTES) return 'Each document must be 10 MB or smaller.';
    if (file.size === 0) return 'That file is empty.';
    return null;
  }

  /** The first thing to fix, or null when it can be sent. */
  problem(): string | null {
    if (this.kind === 'external' && this.headline.trim().length < 3) {
      return 'Say what you studied and where, like "BSc Computer Science, Makerere".';
    }
    if (this.units.size === 0) return 'Choose at least one course unit.';
    if (this.kind === 'student' && [...this.units.values()].some((g) => !g.trim())) {
      return 'Give your grade for each course unit.';
    }
    for (const { kind, label } of EVIDENCE[this.kind]) {
      const file = this.files[kind];
      if (!file) return `Add your ${label.toLowerCase()}.`;
      const problem = ApplicationDraft.fileProblem(file);
      if (problem) return `${label}: ${problem}`;
    }
    return null;
  }

  input(): ApplicationInput {
    return {
      kind: this.kind,
      ...(this.kind === 'external' ? { headline: this.headline.trim() } : {}),
      units: [...this.units].map(([courseUnitId, grade]) =>
        this.kind === 'student' ? { courseUnitId, grade: grade.trim() } : { courseUnitId },
      ),
      files: EVIDENCE[this.kind].flatMap(({ kind }) => {
        const file = this.files[kind];
        return file ? [{ kind, file }] : [];
      }),
    };
  }
}
