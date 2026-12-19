import { catalogueMode, type DataMode } from '@/features/catalogue/models/data-mode';
import { api } from '@/lib/api/client';
import { ApiResourceSource } from './api-resource-source';
import { PreviewResourceSource } from './preview-resource-source';
import type { ResourceSource } from './resource';

/**
 * Notes and past papers follow the catalogue's mode, so a file's details and
 * its pages always come from the same place (the API's ids are not the
 * preview's). Pages: create-reader-pages-source.ts (runs in the browser).
 */
export function createResourceSource(mode: DataMode = catalogueMode()): ResourceSource {
  return mode === 'api' ? new ApiResourceSource(api) : new PreviewResourceSource();
}
