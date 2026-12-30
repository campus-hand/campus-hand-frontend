export type TutorKind = 'student' | 'external';
export type TeachingMode = 'in_person' | 'online';

/** How the tutor was checked, shown as a badge. */
export interface TutorCheck {
  /** "Results slip checked", "ID and degree checked" */
  readonly label: string;
  readonly tone: 'note' | 'plain';
}

/** A course unit the tutor was approved for; senior students show their grade. */
export interface TutorUnit {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly grade: string | null;
}

/** Rough hours they are usually free, a guide only (Kampala time). 0 = Sunday. */
export interface WeeklyHour {
  readonly day: number;
  readonly from: string;
  readonly to: string;
}

/** A tutor as the list and profile need them (plain data, so it can cross to the browser). */
export interface TutorProfile {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly tone: 'sun' | 'forest' | 'red';
  readonly kind: TutorKind;
  /** "Senior student, Year 4 BSc Computer Science" or the external tutor's headline. */
  readonly roleLine: string;
  readonly check: TutorCheck;
  readonly units: readonly TutorUnit[];
  readonly bio: string;
  readonly teachingModes: readonly TeachingMode[];
  readonly weeklyHours: readonly WeeklyHour[];
  readonly rating: { readonly average: number; readonly count: number } | null;
  /** Requests they accepted. */
  readonly sessions: number;
  readonly takingRequests: boolean;
}

export const CHECKS: Record<'results_slip' | 'id_and_degree', TutorCheck> = {
  results_slip: { label: 'Results slip checked', tone: 'note' },
  id_and_degree: { label: 'ID and degree checked', tone: 'plain' },
};

const TONES: TutorProfile['tone'][] = ['sun', 'forest', 'red'];

/** The same tutor always gets the same avatar colour. */
export function toneFor(id: string): TutorProfile['tone'] {
  let sum = 0;
  for (const ch of id) sum = (sum + ch.charCodeAt(0)) % 997;
  return TONES[sum % TONES.length];
}

/** "Brian Okello" -> "BO" */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/** "Brian Okello" -> "Brian" (the first name, for "Request Brian"). */
export function firstNameOf(tutor: Pick<TutorProfile, 'name'>): string {
  return tutor.name.replace(/^(Dr|Mr|Mrs|Ms|Prof)\.\s+/, '').split(/\s+/)[0];
}

/** "4.9 from 12 ratings", or "New tutor" before the first rating. */
export function ratingLabel(tutor: Pick<TutorProfile, 'rating'>): string {
  const r = tutor.rating;
  if (!r) return 'New tutor';
  return `${r.average.toFixed(1)} from ${r.count} rating${r.count === 1 ? '' : 's'}`;
}

/** "32 sessions" */
export function sessionsLabel(tutor: Pick<TutorProfile, 'sessions'>): string {
  return `${tutor.sessions} session${tutor.sessions === 1 ? '' : 's'}`;
}

/** "A in CSC 2100" for each unit with a grade. */
export function gradesOf(tutor: Pick<TutorProfile, 'units'>): string[] {
  return tutor.units.filter((u) => u.grade).map((u) => `${u.grade} in ${u.code}`);
}

const MODE_LABELS: Record<TeachingMode, string> = {
  in_person: 'In person',
  online: 'Online',
};

/** "In person or online" */
export function modesLabel(modes: readonly TeachingMode[]): string {
  return modes
    .map((m, i) => (i === 0 ? MODE_LABELS[m] : MODE_LABELS[m].toLowerCase()))
    .join(' or ');
}

export interface TutorFilters {
  /** Only tutors for this course unit code ("" = all). */
  readonly unitCode: string;
  readonly seniorStudents: boolean;
  readonly external: boolean;
  readonly online: boolean;
}

export const NO_FILTERS: TutorFilters = {
  unitCode: '',
  seniorStudents: false,
  external: false,
  online: false,
};

/**
 * Applies the list's filter chips. "Senior students" and "Graduates" widen
 * each other (either kind); the rest narrow the list.
 */
export function filterTutors(
  tutors: readonly TutorProfile[],
  filters: TutorFilters,
): TutorProfile[] {
  const kinds = new Set<TutorKind>();
  if (filters.seniorStudents) kinds.add('student');
  if (filters.external) kinds.add('external');
  return tutors.filter(
    (t) =>
      (!filters.unitCode || t.units.some((u) => u.code === filters.unitCode)) &&
      (kinds.size === 0 || kinds.has(t.kind)) &&
      (!filters.online || t.teachingModes.includes('online')),
  );
}
