import { expect, test, type Page } from '@playwright/test';

// Runs against the synthetic fixture (npm run build:demo). Paper slides "coding-clock" ->
// "languages" are the default pair; "contributions" (just before) is a color moment.
const slideId = (page: Page) => page.evaluate(() => location.hash.replace('#/s/', ''));
const stage = (page: Page) => page.locator('.wr-stage');
const current = (page: Page) => page.locator('.wr-slide.is-current');
const ready = (page: Page) => expect(page.locator('.wr-stage[data-ready]')).toBeVisible();

async function tapAt(page: Page, fx: number) {
  const box = (await stage(page).boundingBox())!;
  const x = box.x + box.width * fx, y = box.y + box.height * 0.6;
  if (test.info().project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
async function openAt(page: Page, id: string, query = '') {
  await page.goto(`/${query}#/s/${id}`);
  await page.reload(); // a hash-only goto would animate from the previous slide
  await ready(page);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/#/s/coding-clock');
  await page.evaluate(() => localStorage.clear());
  await openAt(page, 'coding-clock');
});

test('tap zones move forward and back', async ({ page }) => {
  await tapAt(page, 0.8);
  await expect.poll(() => slideId(page)).toBe('languages');
  await tapAt(page, 0.1);
  await expect.poll(() => slideId(page)).toBe('coding-clock');
});

test('keyboard: arrows navigate, space pauses, escape pauses', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => slideId(page)).toBe('languages');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => slideId(page)).toBe('coding-clock');
  const pause = page.getByRole('button', { name: /^(Pause|Play)$/ });
  await page.keyboard.press(' ');
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press(' ');
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
});

test('hold pauses, release resumes without navigating', async ({ page }) => {
  const box = (await stage(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6);
  await page.mouse.down();
  await expect(page.locator('.wr-held')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.wr-held')).toBeHidden();
  expect(await slideId(page)).toBe('coding-clock');
});

test('swipe left goes forward', async ({ page }) => {
  const box = (await stage(page).boundingBox())!;
  const y = box.y + box.height * 0.6;
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => slideId(page)).toBe('languages');
});

test('pause button, speed control and jump menu', async ({ page }) => {
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const speed = page.getByRole('button', { name: /Playback speed/ });
  await speed.click();
  await expect(speed).toHaveText('1.5x');
  await speed.click();
  await expect(speed).toHaveText('2x');
  await page.getByRole('button', { name: 'Jump to a slide' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Summary card/ }).click();
  await expect.poll(() => slideId(page)).toBe('summary');
});

test('auto-advances, deep links and resumes', async ({ page }) => {
  // Real time at 2x: an 8 s slide advances in about 4 s.
  await page.getByRole('button', { name: /Playback speed/ }).click();
  await page.getByRole('button', { name: /Playback speed/ }).click();
  await expect.poll(() => slideId(page), { timeout: 9000 }).toBe('languages');
  await page.goto('/#/s/summary');
  await expect.poll(() => slideId(page)).toBe('summary');
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).includes('summary'))).toBe(true);
  await page.goto('/');
  await expect.poll(() => slideId(page)).toBe('summary');
});

test('moving into a color moment floods, and back out', async ({ page }) => {
  await page.keyboard.press('ArrowLeft'); // coding-clock -> contributions (color)
  await expect.poll(() => slideId(page)).toBe('contributions');
  await expect(page.locator('.wr-flood')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => slideId(page)).toBe('coding-clock');
  await expect(page.locator('.wr-flood')).toHaveCount(1);
});

test('quiz: a guess reveals the answer and does not turn the page', async ({ page }) => {
  await openAt(page, 'quiz');
  const options = current(page).locator('.fn-option');
  await expect(options.first()).toBeVisible();
  expect(await options.count()).toBeGreaterThanOrEqual(3);
  await options.first().click();
  await expect(current(page).locator('.fn-option.is-right')).toHaveCount(1);
  expect(await slideId(page)).toBe('quiz');
});

test('bookshelf: a spine pulls out a card and pauses; Esc and a tap outside put it back', async ({ page }) => {
  await openAt(page, 'bookshelf');
  const spine = current(page).getByRole('button', { name: /^Fixture Physics by/ });
  await spine.click();
  const card = current(page).locator('.fn-bookcard');
  await expect(card).toContainText('Fixture Physics');
  await expect(card.getByRole('link')).toHaveAttribute('href', /^https:\/\/openlibrary\.org\//);
  await expect(card.getByRole('link')).toHaveAttribute('rel', /noopener/);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await spine.click();
  await current(page).locator('.fn-backdrop').click({ position: { x: 8, y: 8 } });
  await expect(card).toHaveCount(0);
  expect(await slideId(page)).toBe('bookshelf');
});

test('to name a few: every item and stamp renders', async ({ page }) => {
  await openAt(page, 'off-the-clock');
  await expect(current(page).locator('.fn-sticker')).toHaveCount(4);
  await expect(current(page).locator('.fn-passport')).toHaveCount(1);
});

test('outro replay goes back to the start', async ({ page }) => {
  await openAt(page, 'outro');
  await current(page).getByRole('button', { name: 'Watch again' }).click();
  await expect.poll(() => slideId(page)).toBe('intro');
});

test('debug overlay lists sources and stamps, private names never render', async ({ page }) => {
  await openAt(page, 'top-repos', '?debug=1');
  // The demo user is fictional: every stamp and source says so, and none claims the GitHub API.
  await expect(page.locator('.wr-debug')).toContainText('stamps: Synthetic demo data');
  await expect(page.locator('.wr-debug')).toContainText('Synthetic demo data.');
  await expect(page.locator('.wr-debug')).not.toContainText('GitHub API');
  await openAt(page, 'languages', '?debug=1');
  await expect(page.locator('.wr-debug')).toContainText('Synthetic demo data');
  await expect(page.locator('.wr-debug')).not.toContainText('GitHub API');
  // A slide with several sources shows the demo label once.
  await openAt(page, 'albums', '?debug=1');
  await expect(page.locator('.wr-debug')).toContainText('stamps: Synthetic demo data');
  await expect(page.locator('.wr-debug')).not.toContainText('Synthetic demo data | Synthetic demo data');
  const html = await page.content();
  for (const bad of ['zephyr', 'acme-internal', 'pal-account', 'Planted Client']) expect(html.toLowerCase()).not.toContain(bad.toLowerCase());
});

test('reduced motion renders every slide, with no missing copy', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, 'intro');
  const n = Number((await page.locator('.wr-count').textContent())!.split('/')[1]);
  expect(n).toBeGreaterThan(15);
  for (let i = 0; i < n; i++) {
    await expect(current(page)).toHaveCount(1);
    await expect(current(page)).toBeVisible();
    const text = (await current(page).textContent()) ?? '';
    expect(text, `slide ${await slideId(page)}`).not.toMatch(/\[[\w.]+\?\]/);
    await page.keyboard.press('ArrowRight');
  }
});

test('no console errors or page errors on any slide (WebKit included)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await openAt(page, 'intro');
  const n = Number((await page.locator('.wr-count').textContent())!.split('/')[1]);
  for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(120); }
  expect(errors).toEqual([]);
});
