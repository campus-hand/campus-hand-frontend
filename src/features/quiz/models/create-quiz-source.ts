import type { MageziSourceEnv } from '@/features/magezi/models/create-magezi-source';
import { ApiQuizSource } from './api-quiz-source';
import { PreviewQuizSource } from './preview-quiz-source';
import type { QuizSource } from './quiz';

/** Same rule as Magezi: production and NEXT_PUBLIC_AUTH_MODE=api use the API; elsewhere the preview. */
export function createQuizSource(
  env: MageziSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): QuizSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewQuizSource();
  return new ApiQuizSource(env.apiUrl ?? 'http://localhost:4000');
}
