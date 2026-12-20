import { catalogueMode, type DataMode } from '@/features/catalogue/models/data-mode';
import { ApiCampusPostSource } from './api-campus-post-source';
import type { CampusPostSource } from './campus-post';
import { PreviewCampusPostSource } from './preview-campus-post-source';

/**
 * The campus blog for this environment. Reading needs no account, so it
 * follows the catalogue's rule (see catalogueMode): the API in production and
 * where NEXT_PUBLIC_CATALOGUE_MODE=api, the sample posts elsewhere.
 */
export function createCampusPostSource(
  institutionSlug: string,
  mode: DataMode = catalogueMode(),
  apiUrl: string = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
): CampusPostSource {
  return mode === 'api'
    ? new ApiCampusPostSource(apiUrl, institutionSlug)
    : new PreviewCampusPostSource();
}
