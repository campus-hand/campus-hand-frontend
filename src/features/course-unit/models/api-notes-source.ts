import type { Client } from 'openapi-fetch';
import { materialKindFromApi } from '@/features/home/models/study';
import type { paths } from '@/lib/api/schema';
import { SharedBy } from '@/lib/shared-by';
import {
  type MaterialFile,
  type NotesSource,
  pagesLabel,
  type TopicMaterials,
  type UnitNotes,
} from './materials';

type ApiNote =
  paths['/catalogue/course-units/{id}/notes']['get']['responses'][200]['content']['application/json']['items'][number];

const NO_NOTES: UnitNotes = { topics: [], otherFiles: [], total: 0 };

/** One row of GET /catalogue/course-units/:id/notes as a file card. */
export function noteFileFromApi(n: ApiNote): MaterialFile {
  return {
    id: n.id,
    title: n.title,
    kind: materialKindFromApi(n.kind),
    // "Sarah N., 24 pages" when they chose to show their name, else "Shared by a student, 24 pages".
    meta: [SharedBy.from(n.sharedBy).short, pagesLabel(n.pageCount)].filter(Boolean).join(', '),
  };
}

/**
 * Groups the API's notes by topic position, keeping its order (newest first
 * within a topic). Notes without a topic go to otherFiles.
 */
export function unitNotesFromApi(items: readonly ApiNote[]): UnitNotes {
  const byPosition = new Map<number, { files: MaterialFile[]; tutorials: number }>();
  const otherFiles: MaterialFile[] = [];
  for (const item of items) {
    const file = noteFileFromApi(item);
    if (!item.topic) {
      otherFiles.push(file);
      continue;
    }
    const group = byPosition.get(item.topic.position) ?? { files: [], tutorials: 0 };
    group.files.push(file);
    if (file.kind === 'tutorial') group.tutorials += 1;
    byPosition.set(item.topic.position, group);
  }
  const topics: TopicMaterials[] = [...byPosition].map(([position, group]) => ({
    position,
    files: group.files,
    noteCount: group.files.length - group.tutorials,
    tutorialCount: group.tutorials,
    // TODO(backend): reading progress per topic.
    progress: 'none',
  }));
  return { topics, otherFiles, total: items.length };
}

/** Live notes from the API (anyone can see which exist; opening needs an account). */
export class ApiNotesSource implements NotesSource {
  constructor(private readonly client: Client<paths>) {}

  async forCourseUnit(courseUnitId: string): Promise<UnitNotes> {
    const { data, response } = await this.client.GET('/catalogue/course-units/{id}/notes', {
      params: { path: { id: courseUnitId } },
    });
    if (data) return unitNotesFromApi(data.items);
    if (response.status === 404 || response.status === 400) return NO_NOTES;
    throw new Error(`Notes API answered ${response.status}`);
  }
}
