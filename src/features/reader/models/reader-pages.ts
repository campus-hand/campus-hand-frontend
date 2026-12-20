import type { MaterialKind } from '@/features/home/models/study';
import type { ReaderPage } from './resource';

/** Why there are no pages for a file (from the API). */
export type UnavailableReason = 'not_supported_yet' | 'unreadable' | 'no_file';

/** Why the pages could not be asked for. */
export type PagesProblem =
  /** No session: log in first. */
  | 'signed_out'
  /** Signed in, but no confirmed email or phone yet. */
  | 'confirm'
  /** Not found, or no longer live. */
  | 'missing'
  /** Pages are switched off on this server, or storage is not answering. */
  | 'files_off'
  | 'network';

export type ReaderPagesResult =
  | {
      readonly status: 'ready';
      readonly pages: readonly ReaderPage[];
      /** When the page links stop working; null for preview pages. */
      readonly expiresAt: Date | null;
    }
  /** The pages are being made from the upload: ask again shortly. */
  | { readonly status: 'processing' }
  | { readonly status: 'unavailable'; readonly reason: UnavailableReason }
  | { readonly status: 'problem'; readonly problem: PagesProblem };

export interface ReaderPagesSource {
  load(resourceId: string): Promise<ReaderPagesResult>;
}

/** What the reader says instead of a page, and what it offers to do. */
export interface PagesNotice {
  readonly title: string;
  readonly body: string;
  readonly action: 'retry' | 'confirm' | 'log_in' | 'back' | null;
  /** waiting: pages on their way. locked: needs an account step. problem: anything else. */
  readonly tone: 'waiting' | 'locked' | 'problem';
}

/** How often the reader asks again while pages are being made. */
export const PROCESSING_RETRY_MS = 20_000;

/**
 * Words for every state that is not a page. The confirm gate copy is the
 * owner's (Dec 2026); the rest is TODO(content) until the design covers it.
 */
export class PagesNotices {
  static for(
    result: Exclude<ReaderPagesResult, { status: 'ready' }>,
    kind: MaterialKind,
  ): PagesNotice {
    if (result.status === 'processing') {
      return {
        title: 'Getting the pages ready',
        body: 'This file was shared a short while ago. Its pages show here in a minute or two.',
        action: 'retry',
        tone: 'waiting',
      };
    }
    if (result.status === 'unavailable') {
      switch (result.reason) {
        case 'not_supported_yet':
          return {
            title: 'Pages not ready yet',
            body: 'Word and PowerPoint files open here soon. Try a PDF or photo version for now.',
            action: 'back',
            tone: 'problem',
          };
        case 'unreadable':
          return {
            title: 'This file could not be opened',
            body: 'It looks damaged, so its pages could not be made.',
            action: 'back',
            tone: 'problem',
          };
        case 'no_file':
          return {
            title: 'Nothing to read here',
            body: 'This item is listed without a file.',
            action: 'back',
            tone: 'problem',
          };
      }
    }
    switch (result.problem) {
      case 'confirm':
        return {
          title:
            kind === 'paper'
              ? 'Verify as a student to open past papers'
              : 'Verify as a student to open notes',
          body: 'It takes a minute: we send a code to your email or phone.',
          action: 'confirm',
          tone: 'locked',
        };
      case 'signed_out':
        return {
          title: 'Log in to read this',
          body: 'Past papers and notes open for students with a Campus Hand account.',
          action: 'log_in',
          tone: 'locked',
        };
      case 'missing':
        return {
          title: 'This file is no longer here',
          body: 'It may have been taken down.',
          action: 'back',
          tone: 'problem',
        };
      case 'files_off':
        return {
          title: 'Pages are not opening right now',
          body: 'Our file storage is not answering. Try again in a minute.',
          action: 'retry',
          tone: 'problem',
        };
      case 'network':
        return {
          title: 'We could not load the pages',
          body: 'Check your connection and try again.',
          action: 'retry',
          tone: 'problem',
        };
    }
  }
}
