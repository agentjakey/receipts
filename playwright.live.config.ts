import { defineConfig, devices } from '@playwright/test';

// Smoke tests against a deployed URL. Set E2E_BASE_URL.
// Trailing slash, so relative paths stay under a subpath (GitHub Pages).
const baseURL = process.env.E2E_BASE_URL ? process.env.E2E_BASE_URL.replace(/\/?$/, '/') : undefined;
if (!baseURL) throw new Error('Set E2E_BASE_URL to the deployed site, e.g. https://<project>.pages.dev');
export default defineConfig({
  testDir: 'tests/smoke',
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL, trace: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'] } },
    { name: 'webkit', use: { ...devices['iPhone 14'] } },
  ],
});
