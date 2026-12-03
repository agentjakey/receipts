// The clock-off promise, end to end: publish the demo data as if it were a real user with
// the coding clock off, build the site from that snapshot, and check that no hour-of-day
// value reaches dist/ and the receipt has no peak hour row. Needs the Playwright browser.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { describe, expect, it } from 'vitest';
import config from '../wrapped.config.ts';

const OUT = path.resolve('test-results/clock-off');
const SNAP = path.join(OUT, 'snapshot.json');
const DIST = path.join(OUT, 'dist');
const tsx = (args: string[], env: NodeJS.ProcessEnv = {}) => execFileSync(process.execPath, ['--import', 'tsx', ...args], { stdio: 'pipe', env: { ...process.env, ...env } });

// Template defaults when this is the template (placeholder login); otherwise the same
// setting spelled out, since a personal config may have the clock on.
const template = /^your-/.test(config.user.login);
const disabled = template ? config.disabledSlides : ['coding-clock'];

const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

describe('coding clock off', () => {
  it('is the template default', () => {
    if (template) expect(config.disabledSlides).toContain('coding-clock');
  });

  it('keeps every hour of day out of the built site', async () => {
    fs.rmSync(OUT, { recursive: true, force: true });
    tsx(['scripts/publish.ts', '--fixture', '--as-user', '--disabled', disabled.join(','), '--out', SNAP]);
    const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
    expect(snap.hoursHidden).toBe(true);
    expect(snap.clock.peakHour).toBeNull();
    expect(snap.clock.lateShare).toBeNull();
    expect(snap.clock.hours.every((h: number) => h === 0)).toBe(true);
    expect(snap.clock.grid.flat().every((h: number) => h === 0)).toBe(true);
    expect(snap.firstCommit.hour + snap.firstCommit.minute).toBe(0);

    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'demo', '--outDir', DIST, '--emptyOutDir', '--logLevel', 'error'], { stdio: 'pipe', env: { ...process.env, WRAPPED_SNAPSHOT: SNAP } });

    // The same data with the clock on has real hours: none of those sequences may appear.
    const full = JSON.parse(fs.readFileSync(config.fixture.snapshot, 'utf8'));
    const needles = [full.clock.hours, ...full.clock.grid].filter((r: number[]) => r.some((x) => x > 0)).map((r: number[]) => r.join(','));
    expect(needles.length).toBeGreaterThan(0);
    for (const f of walk(DIST).filter((f) => /\.(js|html|json|css)$/.test(f))) {
      const text = fs.readFileSync(f, 'utf8');
      for (const n of needles) expect(text.includes(n), `${path.relative(OUT, f)} holds an hour histogram`).toBe(false);
    }

    const PORT = 4191;
    const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--mode', 'demo', '--outDir', DIST, '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
    try {
      const base = `http://127.0.0.1:${PORT}`;
      for (let t = 0; t < 120; t++) { try { if ((await fetch(base)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
      const browser = await chromium.launch();
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      await page.goto(`${base}/#/s/summary`);
      await page.locator('.wr-stage[data-ready]').waitFor();
      const receipt = (await page.locator('.wr-slide.is-current').textContent()) ?? '';
      expect(receipt).toContain('Contributions');
      expect(receipt).not.toMatch(/Peak hour/i);
      await page.goto(`${base}/#/s/club`);
      await page.locator('.wr-stage[data-ready]').waitFor();
      const club = (await page.locator('.wr-slide.is-current').textContent()) ?? '';
      expect(club).not.toMatch(/Night Shift|Early Birds/);
      const n = Number((await page.locator('.wr-count').textContent())!.split('/')[1]);
      const ids: string[] = [];
      await page.goto(`${base}/#/s/intro`);
      for (let i = 0; i < n; i++) { ids.push(await page.evaluate(() => location.hash)); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); }
      expect(ids).not.toContain('#/s/coding-clock');
      await browser.close();
    } finally {
      server.kill();
    }
  }, 240_000);
});
