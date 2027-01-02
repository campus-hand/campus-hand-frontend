import type { PlaceSourceEnv } from '@/features/place/models/create-place-source';
import { ApiTutorSource } from './api-tutor-source';
import { PreviewTutorSource } from './preview-tutor-source';
import type { TutorSource } from './tutoring';

/** Same rule as the place and verification: production and NEXT_PUBLIC_AUTH_MODE=api use the API. */
export function createTutorSource(
  env: PlaceSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): TutorSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewTutorSource();
  return new ApiTutorSource(env.apiUrl ?? 'http://localhost:4000');
}
