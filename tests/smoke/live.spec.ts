import { expect, test } from '@playwright/test';

// Smoke checks against a deployed site (any data, not the fixture).
//   E2E_BASE_URL=https://<project>.pages.dev npx playwright test -c playwright.live.config.ts
// Paths are relative, so a subpath (https://<user>.github.io/<repo>/) works too.
test('document headers: strict CSP, noindex, no framing', async ({ request }) => {
  const r = await request.get('./');
  expect(r.status()).toBe(200);
  const h = r.headers();
  if (h['content-security-policy']) {
    // Hosts that set headers (Cloudflare Pages, Vercel): the full set.
    expect(h['content-security-policy']).toContain("default-src 'none'");
    expect(h['content-security-policy']).toContain("img-src 'self'");
    expect(h['content-security-policy']).not.toContain('data:');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-robots-tag']).toContain('noindex');
  } else {
    // GitHub Pages can't set headers: the same policy ships as meta tags.
    const html = await r.text();
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("img-src 'self'");
    expect(csp).not.toContain('data:');
    expect(html).toMatch(/<meta name="robots" content="noindex/);
  }
});

test('link preview: absolute og:image that resolves to a 1200x627 PNG', async ({ page, request }) => {
  await page.goto('./');
  const img = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(img).toMatch(/^https:\/\//);
  const r = await request.get(img!);
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('image/png');
  const b = await r.body();
  expect(b.readUInt32BE(16)).toBe(1200);
  expect(b.readUInt32BE(20)).toBe(627);
});

test('every slide renders under the live CSP with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/s/intro');
  await expect(page.locator('.wr-stage[data-ready]')).toBeVisible();
  const n = Number((await page.locator('.wr-count').textContent())!.split('/')[1]);
  expect(n).toBeGreaterThan(10);
  for (let i = 0; i < n; i++) {
    const text = (await page.locator('.wr-slide.is-current').textContent()) ?? '';
    expect(text, await page.evaluate(() => location.hash)).not.toMatch(/\[[\w.]+\?\]|undefined|NaN/);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
  }
  expect(errors).toEqual([]);
});

test('keyboard and deep links move between slides', async ({ page }) => {
  await page.goto('./#/s/summary');
  await expect(page.locator('.wr-stage[data-ready]')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => page.evaluate(() => location.hash)).not.toBe('#/s/summary');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/s/summary');
});
