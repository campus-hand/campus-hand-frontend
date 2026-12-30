import type { MaterialKind } from '@/features/home/models/study';

export interface MaterialFile {
  readonly id: string;
  readonly title: string;
  readonly kind: MaterialKind;
  /** "Mr. Okello, 24 pages", "2 pages"; empty when there is nothing to say yet. */
  readonly meta: string;
}

export type TopicProgress = 'revised' | 'current' | 'none';

export interface TopicMaterials {
  /** Matches the catalogue topic position (1, 2, …). */
  readonly position: number;
  readonly files: readonly MaterialFile[];
  /** Counts shown under the topic when it is closed, e.g. "3 notes, 1 tutorial". */
  readonly noteCount: number;
  readonly tutorialCount: number;
  readonly progress: TopicProgress;
}

export interface PastPaper {
  readonly id: string;
  /** "Dec 2024" */
  readonly sitting: string;
  readonly title: string;
  readonly withAnswers: boolean;
  /** Average stars to one decimal place; null until someone rates it. */
  readonly rating: number | null;
  readonly ratingCount: number;
}

export interface PastPapersSource {
  /** Live past papers of a course unit, newest exam first. */
  forCourseUnit(courseUnitId: string): Promise<PastPaper[]>;
}

export interface UnitTutor {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  /** "A in CSC 2100, results slip checked" */
  readonly summary: string;
  readonly tone: 'sun' | 'forest' | 'red';
}

export interface CourseUnitMaterials {
  readonly lecturer: string | null;
  readonly following: boolean;
  readonly topics: readonly TopicMaterials[];
  /** Notes that are not in any topic yet, newest first. */
  readonly otherFiles: readonly MaterialFile[];
  readonly totals: { readonly notes: number; readonly papers: number; readonly tutors: number };
  readonly pastPapers: readonly PastPaper[];
  readonly tutors: readonly UnitTutor[];
}

export interface MaterialsSource {
  forCourseUnit(code: string): Promise<CourseUnitMaterials>;
}

/** A course unit's live notes, tutorials and books, by topic. */
export interface UnitNotes {
  readonly topics: readonly TopicMaterials[];
  readonly otherFiles: readonly MaterialFile[];
  readonly total: number;
}

export interface NotesSource {
  /** Live notes of a course unit (everything but past papers). */
  forCourseUnit(courseUnitId: string): Promise<UnitNotes>;
}

export const EMPTY_MATERIALS: CourseUnitMaterials = {
  lecturer: null,
  following: false,
  topics: [],
  otherFiles: [],
  totals: { notes: 0, papers: 0, tutors: 0 },
  pastPapers: [],
  tutors: [],
};

/** Every file of a course unit: topic by topic, then the ones not in a topic. */
export function allFiles(m: Pick<CourseUnitMaterials, 'topics' | 'otherFiles'>): MaterialFile[] {
  return [...m.topics.flatMap((t) => t.files), ...m.otherFiles];
}

/**
 * Files to list apart from the topic rows: those not in a topic, plus those in
 * a topic position the course unit does not show (so no note is ever hidden).
 */
export function looseFiles(
  m: Pick<CourseUnitMaterials, 'topics' | 'otherFiles'>,
  shownPositions: readonly number[],
): MaterialFile[] {
  const shown = new Set(shownPositions);
  return [
    ...m.topics.filter((t) => !shown.has(t.position)).flatMap((t) => t.files),
    ...m.otherFiles,
  ];
}

/** "1 page", "24 pages"; empty while the page count is not known yet. */
export function pagesLabel(count: number | null | undefined): string {
  if (count == null || count < 1) return '';
  return `${count} page${count === 1 ? '' : 's'}`;
}

/** "3 notes, 1 tutorial", "4 notes", "No notes yet". */
export function topicSummary(t: Pick<TopicMaterials, 'noteCount' | 'tutorialCount'>): string {
  const parts: string[] = [];
  if (t.noteCount > 0) parts.push(`${t.noteCount} note${t.noteCount === 1 ? '' : 's'}`);
  if (t.tutorialCount > 0) {
    parts.push(`${t.tutorialCount} tutorial${t.tutorialCount === 1 ? '' : 's'}`);
  }
  return parts.length > 0 ? parts.join(', ') : 'No notes yet';
}

/** "18 notes, 6 past papers, 3 tutors." */
export function totalsSentence(totals: CourseUnitMaterials['totals']): string {
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  return `${n(totals.notes, 'note')}, ${n(totals.papers, 'past paper')}, ${n(totals.tutors, 'tutor')}.`;
}
