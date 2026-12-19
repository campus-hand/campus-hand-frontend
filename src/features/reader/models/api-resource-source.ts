import type { Client } from 'openapi-fetch';
import type { MaterialKind } from '@/features/home/models/study';
import type { paths } from '@/lib/api/schema';
import { ExamDate } from '@/lib/exam-date';
import type { ReaderResource, ResourceSource } from './resource';

type ApiItem = paths['/resources/{id}']['get']['responses'][200]['content']['application/json'];

const KINDS: Record<string, MaterialKind> = {
  lecture_notes: 'lecture',
  daily_notes: 'daily',
  past_paper: 'paper',
  tutorial: 'tutorial',
  book: 'lecture',
  other: 'daily',
};

const STAMPS: Record<MaterialKind, string> = {
  lecture: 'NOTES',
  daily: 'NOTES',
  paper: 'PAPER',
  tutorial: 'TUTORIAL',
};

/** TODO(content): Magezi's first suggestions on a real file. */
const SUGGESTIONS: Record<'paper' | 'notes', readonly string[]> = {
  paper: ['Explain this question', 'Give me a hint', 'Explain more simply'],
  notes: ['Explain this page', 'Explain more simply'],
};

/** GET /resources/:id as the reader's header details. */
export function readerResourceFromApi(item: ApiItem): ReaderResource {
  const kind = KINDS[item.kind] ?? 'daily';
  const exam = kind === 'paper' ? ExamDate.from(item.examYear, item.examMonth) : null;
  return {
    id: item.id,
    title: kind === 'paper' ? `Past paper, ${item.title}` : item.title,
    kind,
    courseUnitCode: item.courseUnit.code,
    courseUnitTitle: item.courseUnit.title,
    when: exam?.long ?? item.topic?.title ?? '',
    // Students read page images; there is no download.
    sizeLabel: null,
    stamp: exam?.stamp ?? STAMPS[kind],
    startPage: 0,
    pageCount: item.pageCount ?? null,
    suggestions: SUGGESTIONS[kind === 'paper' ? 'paper' : 'notes'],
  };
}

/** A live note or past paper's details from the API (public, no file link). */
export class ApiResourceSource implements ResourceSource {
  constructor(private readonly client: Client<paths>) {}

  async find(id: string): Promise<ReaderResource | null> {
    const { data, response } = await this.client.GET('/resources/{id}', {
      params: { path: { id } },
    });
    if (data) return readerResourceFromApi(data);
    if (response.status === 404 || response.status === 400) return null;
    throw new Error(`Resource API answered ${response.status}`);
  }
}
