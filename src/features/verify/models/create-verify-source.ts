import type { PlaceSourceEnv } from '@/features/place/models/create-place-source';
import { ApiVerifySource } from './api-verify-source';
import { PreviewVerifySource } from './preview-verify-source';
import type { VerifySource } from './verification';

/** Same rule as the place: production and NEXT_PUBLIC_AUTH_MODE=api use the API. */
export function createVerifySource(
  env: PlaceSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): VerifySource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewVerifySource();
  return new ApiVerifySource(env.apiUrl ?? 'http://localhost:4000');
}
