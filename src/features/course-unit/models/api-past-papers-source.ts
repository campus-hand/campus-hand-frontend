import type { Client } from 'openapi-fetch';
import type { paths } from '@/lib/api/schema';
import { ExamDate } from '@/lib/exam-date';
import type { PastPaper, PastPapersSource } from './materials';

type ApiPaper =
  paths['/catalogue/course-units/{id}/past-papers']['get']['responses'][200]['content']['application/json']['items'][number];

/** One row of GET /catalogue/course-units/:id/past-papers for the course unit page. */
export function pastPaperFromApi(p: ApiPaper): PastPaper {
  return {
    id: p.id,
    // TODO(content): label for a paper whose year the uploader did not give.
    sitting: ExamDate.from(p.examYear, p.examMonth)?.short ?? 'Undated',
    title: p.title,
    withAnswers: p.hasAnswers,
    rating: p.rating.average ?? null,
    ratingCount: p.rating.count,
  };
}

/** Live past papers from the API (anyone can see which exist; opening needs an account). */
export class ApiPastPapersSource implements PastPapersSource {
  constructor(private readonly client: Client<paths>) {}

  async forCourseUnit(courseUnitId: string): Promise<PastPaper[]> {
    const { data, response } = await this.client.GET('/catalogue/course-units/{id}/past-papers', {
      params: { path: { id: courseUnitId } },
    });
    if (data) return data.items.map(pastPaperFromApi);
    if (response.status === 404 || response.status === 400) return [];
    throw new Error(`Past papers API answered ${response.status}`);
  }
}
