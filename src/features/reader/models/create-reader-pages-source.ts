import type { DataMode } from '@/features/catalogue/models/data-mode';
import { ApiReaderPagesSource } from './api-reader-pages-source';
import { PreviewReaderPagesSource } from './preview-resource-source';
import type { ReaderPagesSource } from './reader-pages';

/** Pages come from where the file's details came from (the server passes its mode). */
export function createReaderPagesSource(
  mode: DataMode,
  apiUrl: string = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
): ReaderPagesSource {
  return mode === 'api' ? new ApiReaderPagesSource(apiUrl) : new PreviewReaderPagesSource();
}
