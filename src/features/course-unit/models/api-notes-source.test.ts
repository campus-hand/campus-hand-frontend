import { http, HttpResponse } from 'msw';
import createClient from 'openapi-fetch';
import { describe, expect, it } from 'vitest';
import { materialKindFromApi } from '@/features/home/models/study';
import type { paths } from '@/lib/api/schema';
import { server } from '@/test/msw/server';
import { ApiNotesSource, noteFileFromApi, unitNotesFromApi } from './api-notes-source';
import { allFiles, looseFiles, pagesLabel } from './materials';

const API = 'http://api.test';
const UNIT = '4b0c5e0e-1d2f-4a8b-9c3d-2e1f0a9b8c7d';

const note = (overrides: Record<string, unknown> = {}) => ({
  id: 'n1',
  kind: 'lecture_notes',
  title: 'Lecture 5: Binary search trees',
  pageCount: 24,
  topic: { id: 't4', position: 4, title: 'Trees' },
  publishedAt: '2026-12-01T08:00:00.000Z',
  rating: { average: null, count: 0 },
  ...overrides,
});

describe('notes from the API', () => {
  it('shows each note as a file card with who shared it and its page count', () => {
    expect(noteFileFromApi(note() as never)).toEqual({
      id: 'n1',
      title: 'Lecture 5: Binary search trees',
      kind: 'lecture',
      meta: 'Shared by a student, 24 pages',
    });
    expect(noteFileFromApi(note({ pageCount: 1, kind: 'tutorial' }) as never)).toMatchObject({
      kind: 'tutorial',
      meta: 'Shared by a student, 1 page',
    });
    expect(noteFileFromApi(note({ pageCount: null }) as never).meta).toBe('Shared by a student');
    expect(
      noteFileFromApi(
        note({
          sharedBy: { label: 'student', name: 'Sarah N.', programme: null, yearOfStudy: 2 },
        }) as never,
      ).meta,
    ).toBe('Sarah N., 24 pages');
    expect(
      noteFileFromApi(note({ sharedBy: { label: 'official', name: 'Okello Daniel' } }) as never)
        .meta,
    ).toBe('Official: Okello Daniel, 24 pages');
  });

  it('maps every API kind, books as lecture notes and anything else as daily notes', () => {
    expect(
      ['lecture_notes', 'daily_notes', 'past_paper', 'tutorial', 'book', 'other', 'new'].map(
        materialKindFromApi,
      ),
    ).toEqual(['lecture', 'daily', 'paper', 'tutorial', 'lecture', 'daily', 'daily']);
  });

  it('groups notes by topic in the API’s order and keeps notes without a topic apart', () => {
    const notes = unitNotesFromApi([
      note({ id: 'a' }),
      note({ id: 'b', kind: 'tutorial' }),
      note({ id: 'c', kind: 'daily_notes' }),
      note({ id: 'd', topic: { id: 't6', position: 6, title: 'Graphs' }, kind: 'book' }),
      note({ id: 'e', topic: null, kind: 'other' }),
    ] as never);
    expect(notes.total).toBe(5);
    expect(notes.topics).toEqual([
      expect.objectContaining({ position: 4, noteCount: 2, tutorialCount: 1, progress: 'none' }),
      expect.objectContaining({ position: 6, noteCount: 1, tutorialCount: 0 }),
    ]);
    expect(notes.topics[0]?.files.map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(notes.otherFiles.map((f) => f.id)).toEqual(['e']);
    expect(allFiles(notes).map((f) => f.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(unitNotesFromApi([])).toEqual({ topics: [], otherFiles: [], total: 0 });
    // Topic 6 is not shown on the page, so its note joins the ones without a topic.
    expect(looseFiles(notes, [1, 2, 3, 4, 5]).map((f) => f.id)).toEqual(['d', 'e']);
    expect(looseFiles(notes, [4, 6]).map((f) => f.id)).toEqual(['e']);
  });

  it('labels page counts', () => {
    expect(pagesLabel(2)).toBe('2 pages');
    expect(pagesLabel(0)).toBe('');
    expect(pagesLabel(undefined)).toBe('');
  });

  it('lists a course unit’s notes, none when it is not found, and throws when the API fails', async () => {
    server.use(
      http.get(`${API}/catalogue/course-units/${UNIT}/notes`, () =>
        HttpResponse.json({ items: [note()] }),
      ),
      http.get(`${API}/catalogue/course-units/gone/notes`, () =>
        HttpResponse.json({}, { status: 404 }),
      ),
      http.get(`${API}/catalogue/course-units/bad/notes`, () =>
        HttpResponse.json({}, { status: 400 }),
      ),
      http.get(`${API}/catalogue/course-units/down/notes`, () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    const source = new ApiNotesSource(createClient<paths>({ baseUrl: API }));
    expect((await source.forCourseUnit(UNIT)).topics[0]?.files[0]?.meta).toBe(
      'Shared by a student, 24 pages',
    );
    expect((await source.forCourseUnit('gone')).total).toBe(0);
    expect((await source.forCourseUnit('bad')).total).toBe(0);
    await expect(source.forCourseUnit('down')).rejects.toThrow('Notes API answered 500');
  });
});
