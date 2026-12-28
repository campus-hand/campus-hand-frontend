// Server-side data for the student app. Each function returns plain data so it
// can be cached ('use cache') and handed to client components.
import { cacheLife } from 'next/cache';
import { connection } from 'next/server';
import type { CourseUnitDetail, TermCourseUnit } from '@/features/catalogue/models/catalogue';
import type { CampusPost } from '@/features/campus/models/campus-post';
import { createCampusPostSource } from '@/features/campus/models/create-campus-post-source';
import { createCatalogueSource } from '@/features/catalogue/models/create-catalogue-source';
import { catalogueMode } from '@/features/catalogue/models/data-mode';
import { ApiNotesSource } from '@/features/course-unit/models/api-notes-source';
import { ApiPastPapersSource } from '@/features/course-unit/models/api-past-papers-source';
import { type CourseUnitMaterials, EMPTY_MATERIALS } from '@/features/course-unit/models/materials';
import { PreviewMaterialsSource } from '@/features/course-unit/models/preview-materials-source';
import { api } from '@/lib/api/client';
import type { QuizDefinition } from '@/features/quiz/models/quiz';
import { PreviewQuizSource } from '@/features/quiz/models/preview-quiz-source';
import { createResourceSource } from '@/features/reader/models/create-reader-sources';
import type { ReaderResource } from '@/features/reader/models/resource';
import { PreviewTutorSource } from '@/features/tutors/models/preview-tutor-source';
import { EMPTY_PLACEMENT, type Placement } from '@/features/upload/models/placement';
import type { TutorProfile } from '@/features/tutors/models/tutors';
import { PreviewViewerSource, type StudyPlace, type Viewer } from '@/features/viewer/models/viewer';
import { SiteRoutes } from '@/lib/routes';

export interface TermUnits {
  readonly programmeName: string | null;
  readonly units: readonly TermCourseUnit[];
}

/** The signed-in student (a preview student until sign-in exists). */
export function getViewer(): Promise<Viewer> {
  return new PreviewViewerSource(catalogueMode()).current();
}

/** The viewer's course units this semester, from the catalogue. */
export async function getTermUnits(place: StudyPlace): Promise<TermUnits> {
  'use cache';
  cacheLife('minutes');
  const catalogue = createCatalogueSource();
  const programme = await catalogue.findProgramme(place.institutionSlug, place.programmeCode);
  if (!programme) return { programmeName: null, units: [] };
  const units = await catalogue.termCourseUnits(programme.id, place.year, place.semester);
  return { programmeName: programme.name, units };
}

/** One course unit from the catalogue, or null when it does not exist (or is not public). */
export async function getCourseUnit(id: string): Promise<CourseUnitDetail | null> {
  'use cache';
  cacheLife('minutes');
  return createCatalogueSource().courseUnit(id);
}

/**
 * Notes, past papers and tutors for a course unit. With the API: its live
 * notes by topic and its live past papers (tutors come in a later PR, so they
 * stay empty rather than showing sample data). Otherwise the design's sample data.
 */
export async function getMaterials(unit: {
  id: string;
  code: string;
}): Promise<CourseUnitMaterials> {
  'use cache';
  cacheLife('minutes');
  if (catalogueMode() !== 'api') return new PreviewMaterialsSource().forCourseUnit(unit.code);
  const [notes, pastPapers] = await Promise.all([
    new ApiNotesSource(api).forCourseUnit(unit.id),
    new ApiPastPapersSource(api).forCourseUnit(unit.id),
  ]);
  return {
    ...EMPTY_MATERIALS,
    topics: notes.topics,
    otherFiles: notes.otherFiles,
    pastPapers,
    totals: { ...EMPTY_MATERIALS.totals, notes: notes.total, papers: pastPapers.length },
  };
}

/** A live note or past paper's details for the reader (its pages load in the browser). */
export async function getResource(id: string): Promise<ReaderResource | null> {
  'use cache';
  cacheLife('minutes');
  return createResourceSource().find(id);
}

/**
 * The time of this request, in ms. Waits for the request first, so pages that
 * show "today" or "free now" render per request instead of at build time.
 */
export async function requestTimeMs(): Promise<number> {
  await connection();
  return Date.now();
}

/** Tutors (preview data until the tutoring requests API exists). */
export function getTutors(): Promise<TutorProfile[]> {
  return new PreviewTutorSource().list();
}

export function getTutor(id: string): Promise<TutorProfile | null> {
  return new PreviewTutorSource().find(id);
}

/**
 * The viewer's own university, programme, year and semester as upload picks,
 * so the upload form starts filled in. Null when the programme is not in the catalogue.
 */
export async function getProfilePlacement(place: StudyPlace): Promise<Placement | null> {
  'use cache';
  cacheLife('minutes');
  const programme = await createCatalogueSource().findProgramme(
    place.institutionSlug,
    place.programmeCode,
  );
  if (!programme) return null;
  return {
    ...EMPTY_PLACEMENT,
    institutionSlug: place.institutionSlug,
    programmeId: programme.id,
    year: place.year,
    semester: place.semester,
  };
}

/** Live campus blog posts at the viewer's university, checked by a moderator. */
export async function getCampusPosts(): Promise<CampusPost[]> {
  const viewer = await getViewer();
  return createCampusPostSource(viewer.studyPlace.institutionSlug).list();
}

/** One live post (any university's), or null. */
export async function getCampusPost(slug: string): Promise<CampusPost | null> {
  const viewer = await getViewer();
  return createCampusPostSource(viewer.studyPlace.institutionSlug).find(slug);
}

/** A topic's quiz (preview data until Magezi builds quizzes). */
export function getQuiz(topicId: string): Promise<QuizDefinition | null> {
  return new PreviewQuizSource().forTopic(topicId);
}

/**
 * Where "back" goes for something in a course unit: that course unit's page
 * when it is one of the viewer's units this semester, otherwise Home.
 */
export async function courseUnitLink(
  code: string,
  place: StudyPlace,
): Promise<{ href: string; label: string }> {
  const { units } = await getTermUnits(place);
  const unit = units.find((u) => u.code === code);
  return unit
    ? { href: SiteRoutes.courseUnit(unit.id), label: code }
    : { href: SiteRoutes.appHome, label: 'Home' };
}
