import { type PreviewResource, previewResources } from '../content/preview-resources';
import type { ReaderPagesResult, ReaderPagesSource } from './reader-pages';
import type { ReaderResource, ResourceSource } from './resource';

/** Sample files from the design, used when the app is not reading the API. */
export class PreviewResourceSource implements ResourceSource {
  constructor(private readonly resources: readonly PreviewResource[] = previewResources) {}

  async find(id: string): Promise<ReaderResource | null> {
    const found = this.resources.find((r) => r.id === id);
    if (!found) return null;
    // Details only: pages load separately, as they do from the API.
    const details: ReaderResource & { pages?: unknown } = { ...found };
    delete details.pages;
    return details;
  }
}

/** The sample files' text pages. */
export class PreviewReaderPagesSource implements ReaderPagesSource {
  constructor(private readonly resources: readonly PreviewResource[] = previewResources) {}

  async load(resourceId: string): Promise<ReaderPagesResult> {
    const found = this.resources.find((r) => r.id === resourceId);
    if (!found) return { status: 'problem', problem: 'missing' };
    return { status: 'ready', pages: found.pages, expiresAt: null };
  }
}
