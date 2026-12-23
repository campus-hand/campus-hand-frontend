import { defineConfig, devices } from '@playwright/test';

/**
 * Read-only smoke tests (titles with @smoke) against a deployed site, e.g.
 * staging after each deploy: E2E_BASE_URL=https://staging.campushand.com.
 * No sign-ups or anything else that sends real email or changes data.
 */
export default defineConfig({
  testDir: './tests/e2e',
  grep: /@smoke/,
  forbidOnly: !!process.env.CI,
  retries: 2,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://staging.campushand.com',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'pixel-7', use: { ...devices['Pixel 7'] } }],
});
