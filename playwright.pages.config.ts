import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

// The same suite, served the way Cloudflare Pages serves it: `wrangler pages dev` on the
// fixture build, so dist/_headers (CSP and the rest) and routing apply exactly as live.
//   npx playwright test -c playwright.pages.config.ts
// Against a deployed URL instead: E2E_BASE_URL=https://... npx playwright test -c playwright.pages.config.ts
const remote = process.env.E2E_BASE_URL;
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: remote ?? 'http://127.0.0.1:8788' },
  webServer: remote ? undefined : {
    command: 'npm run build:demo && npx wrangler pages dev dist --port 8788 --ip 127.0.0.1',
    url: 'http://127.0.0.1:8788',
    timeout: 240_000,
    reuseExistingServer: false,
  },
});
