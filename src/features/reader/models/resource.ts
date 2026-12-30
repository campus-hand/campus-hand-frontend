import type { MaterialKind } from '@/features/home/models/study';

/**
 * One block of a page as the reader draws it on the ruled sheet. Text may
 * mark terms with ==double equals== to highlight them (see rich-text.ts).
 */
export type PageBlock =
  | { readonly kind: 'section'; readonly text: string }
  | { readonly kind: 'heading'; readonly text: string }
  | { readonly kind: 'paragraph'; readonly text: string }
  | {
      readonly kind: 'question';
      /** "2." on the first part of a question, nothing on later parts. */
      readonly number?: string;
      /** "(a)" */
      readonly part?: string;
      readonly text: string;
      readonly marks?: number;
      /** What Magezi calls this part, e.g. "2(a)". */
      readonly ref?: string;
    };

/**
 * A page in the reader: the design's sample text (preview), or an image of
 * the real page that the API made from the upload. Students never get the
 * file itself, only these images.
 */
export type ReaderPage =
  | { readonly kind: 'text'; readonly blocks: readonly PageBlock[] }
  | {
      readonly kind: 'image';
      /** 1, 2, 3 … */
      readonly number: number;
      /** Short-lived link to the WebP image. */
      readonly url: string;
      readonly width: number;
      readonly height: number;
    };

/** A note, past paper or tutorial opened in the reader (its details, not its pages). */
export interface ReaderResource {
  readonly id: string;
  /** "Past paper, Paper 1" */
  readonly title: string;
  readonly kind: MaterialKind;
  readonly courseUnitCode: string;
  readonly courseUnitTitle: string;
  /** "December 2024", "Lecture 5" …; empty when there is nothing to say. */
  readonly when: string;
  /** "1.1 MB" for the preview's download button; null when there is no download. */
  readonly sizeLabel: string | null;
  /** Short date for the shelf stamp, e.g. "DEC 2024". */
  readonly stamp: string;
  /** Page to open on (0-based), e.g. where the student stopped. */
  readonly startPage: number;
  /** Page count when known before the pages load. */
  readonly pageCount: number | null;
  /** Questions Magezi offers first on this resource. */
  readonly suggestions: readonly string[];
  /** "Shared by Sarah N., BSc Computer Science, Year 2" or "Shared by a student"; absent in the preview. */
  readonly sharedBy?: string;
}

export interface ResourceSource {
  /** null when there is no such resource (or it is not live). */
  find(id: string): Promise<ReaderResource | null>;
}

/** "CSC 2100 Data Structures and Algorithms, December 2024. Shared by a student" */
export function longSubtitle(r: ReaderResource): string {
  const unit = `${r.courseUnitCode} ${r.courseUnitTitle}`;
  const where = r.when ? `${unit}, ${r.when}` : unit;
  return r.sharedBy ? `${where}. ${r.sharedBy}` : where;
}

/** "CSC 2100, Dec 2024, p. 2 of 6" */
export function shortSubtitle(r: ReaderResource, pageIndex: number, total: number): string {
  const when = r.when.replace(/^(\w{3})\w+ /, '$1 ');
  const parts = [r.courseUnitCode, when, total > 0 ? `p. ${pageIndex + 1} of ${total}` : ''];
  return parts.filter(Boolean).join(', ');
}

/** Keeps a page number inside a file of `total` pages (0-based). */
export function clampPage(total: number, index: number): number {
  return Math.min(Math.max(0, index), Math.max(0, total - 1));
}
