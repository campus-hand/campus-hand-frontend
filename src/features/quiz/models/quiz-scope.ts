import type { QuizScope } from './quiz';

type Query = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;

/** The scope from SiteRoutes.quizStart's query, or null without a course unit. */
export function scopeFromQuery(q: Query): QuizScope | null {
  const courseUnitId = one(q.unit);
  if (!courseUnitId) return null;
  const page = Number(one(q.page));
  return {
    courseUnitId,
    courseUnitCode: one(q.code)?.slice(0, 20),
    topicId: one(q.topic),
    resourceId: one(q.file),
    pageNumber: Number.isInteger(page) && page >= 1 ? page : undefined,
    about: one(q.about)?.slice(0, 300),
  };
}
