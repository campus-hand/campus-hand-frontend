/** A live institution a student can pick. */
export interface PlaceInstitution {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly shortName: string;
}

/** A programme at that institution, e.g. "BSc Computer Science". */
export interface PlaceProgramme {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly durationYears: number;
}

/** Where a student studies (AUTH-06). */
export interface StudentPlace {
  readonly institution: PlaceInstitution;
  readonly programme: PlaceProgramme;
  readonly yearOfStudy: number;
  readonly semester: number;
}

export interface PlaceSummary {
  readonly place: StudentPlace | null;
  /** Until verified, the institution changes once every 30 days: when it can next change. */
  readonly institutionLockedUntil: Date | null;
}

export type PlaceProblem =
  | 'signed_out'
  | 'network'
  | 'too_many'
  | 'institution_locked'
  | 'institution_not_found'
  | 'programme_not_found'
  | 'year_out_of_range';

export type PlaceResult =
  | { readonly ok: true; readonly summary: PlaceSummary }
  | { readonly ok: false; readonly problem: PlaceProblem; readonly nextChangeAt?: Date };

export interface SetPlace {
  readonly institutionId: string;
  readonly programmeId: string;
  readonly yearOfStudy: number;
  readonly semester: number;
}

/**
 * The student's place and what they can pick from. The API implements it in
 * production (and with NEXT_PUBLIC_AUTH_MODE=api); the preview keeps it in the tab.
 */
export interface PlaceSource {
  readonly mode: 'api' | 'preview';
  current(): Promise<PlaceResult>;
  save(input: SetPlace): Promise<PlaceResult>;
  /** Live institutions; null when they could not be loaded. */
  institutions(): Promise<PlaceInstitution[] | null>;
  /** An institution's programmes; null when they could not be loaded. */
  programmes(institutionSlug: string): Promise<PlaceProgramme[] | null>;
  /** Codes of the course units for a term ([] when none or not loaded). */
  termUnitCodes(programmeId: string, year: number, semester: number): Promise<string[]>;
}

/** The semesters offered in the picker (the catalogue allows a third, recess term, later). */
export const SEMESTERS = [1, 2] as const;

export type PlaceStep = 'institution' | 'programme' | 'term';

/** The steps, in order, for the "n of 3" progress. */
export const PLACE_STEPS: readonly PlaceStep[] = ['institution', 'programme', 'term'];

/**
 * What the student has picked so far. Picking an institution clears the
 * programme; picking a programme keeps the year only if the programme lasts
 * that long.
 */
export class PlaceDraft {
  constructor(
    readonly institution: PlaceInstitution | null = null,
    readonly programme: PlaceProgramme | null = null,
    readonly year: number | null = null,
    readonly semester: number = 1,
  ) {}

  static from(place: StudentPlace | null): PlaceDraft {
    if (!place) return new PlaceDraft();
    return new PlaceDraft(place.institution, place.programme, place.yearOfStudy, place.semester);
  }

  withInstitution(institution: PlaceInstitution): PlaceDraft {
    if (this.institution?.id === institution.id) return this;
    return new PlaceDraft(institution, null, null, this.semester);
  }

  withProgramme(programme: PlaceProgramme): PlaceDraft {
    const year = this.year !== null && this.year <= programme.durationYears ? this.year : null;
    return new PlaceDraft(this.institution, programme, year, this.semester);
  }

  withYear(year: number): PlaceDraft {
    return new PlaceDraft(this.institution, this.programme, year, this.semester);
  }

  withSemester(semester: number): PlaceDraft {
    return new PlaceDraft(this.institution, this.programme, this.year, semester);
  }

  /** 1 to the programme's length. */
  get years(): number[] {
    const n = this.programme?.durationYears ?? 0;
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  /** What to save, or null while something is missing. */
  toSave(): SetPlace | null {
    if (!this.institution || !this.programme || this.year === null) return null;
    return {
      institutionId: this.institution.id,
      programmeId: this.programme.id,
      yearOfStudy: this.year,
      semester: this.semester,
    };
  }
}

/** Programmes whose name or code holds every word typed, case and spaces ignored. */
export function matchesProgramme(programme: PlaceProgramme, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = `${programme.name} ${programme.code}`.toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/** "19 January 2027", in Kampala time. */
export function changeDateLabel(date: Date): string {
  return new Intl.DateTimeFormat('en-UG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Kampala',
  }).format(date);
}

/** What to tell the student when saving did not work. */
export function placeProblemMessage(problem: PlaceProblem, nextChangeAt?: Date): string {
  switch (problem) {
    case 'signed_out':
      return 'Log in again to save your course.';
    case 'too_many':
      return 'Too many changes in a minute. Wait a moment and try again.';
    case 'institution_locked':
      return nextChangeAt
        ? `You can change your university again on ${changeDateLabel(nextChangeAt)}.`
        : 'You changed your university recently. Try again later.';
    case 'institution_not_found':
      return 'That university is not open on Campus Hand yet. Pick another one.';
    case 'programme_not_found':
      return 'That programme is not offered at this university. Pick another one.';
    case 'year_out_of_range':
      return 'That year is past the length of the programme. Pick another year.';
    case 'network':
      return 'We could not reach Campus Hand. Check your connection and try again.';
  }
}
