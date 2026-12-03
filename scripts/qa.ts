// QA against the current build (real data on your machine, the fixture in CI):
//  - a screenshot of every slide at 390x844, 412x915 and 1440x900
//  - a 320 px wide overflow check on every slide (fails the run on overflow)
//  - frame strips of the ink-flood transitions into and out of a color moment
//  - page-turn cost: longest task per forward turn over --runs passes (default 10), 4x
//    CPU throttle, median/p90/max plus a frame breakdown. Reported, not a CI gate.
//    --perf-only skips screenshots, overflow and strips.
// Output goes to --out (default notes/qa, gitignored).
//   npm run build && npm run qa
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';

const arg = (k: string, d: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1]! : d);
const OUT = arg('--out', 'notes/qa');
const MODE = arg('--mode', 'production');
const SKIP_SHOTS = process.argv.includes('--no-shots');
const PERF_ONLY = process.argv.includes('--perf-only');
const NO_PERF = process.argv.includes('--no-perf');
const RUNS = NO_PERF ? 0 : Number(arg('--runs', '10'));
const SIZES: [number, number][] = [[390, 844], [412, 915], [1440, 900]];
const PORT = 4174;
const BASE = `http://127.0.0.1:${PORT}`;

async function waitFor(url: string, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
  throw new Error(`server did not start: ${url}`);
}
async function open(page: Page, id: string) {
  await page.goto(`${BASE}/#/s/${id}`);
  await page.reload();
  await page.locator('.wr-stage[data-ready]').waitFor();
}
async function slideIds(page: Page): Promise<string[]> {
  await open(page, 'intro');
  await page.getByRole('button', { name: 'Jump to a slide' }).click();
  const n = await page.locator('.wr-menu-item').count();
  await page.keyboard.press('Escape');
  const ids: string[] = [];
  await open(page, 'intro');
  for (let i = 0; i < n; i++) {
    ids.push(await page.evaluate(() => location.hash.replace('#/s/', '')));
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
  }
  return ids;
}
/** Elements that leave the slide box (intentional bleeds are marked data-bleed or aria-hidden). */
const overflowProbe = () => {
  const slide = document.querySelector('.wr-slide:not(.wr-prewarm)') as HTMLElement;
  const box = slide.getBoundingClientRect();
  const bad: string[] = [];
  for (const el of slide.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('[data-bleed],[aria-hidden="true"],.fn-shelf,.sr-only')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const text = (el.textContent ?? '').trim().slice(0, 40);
    if (r.right > box.right + 1 || r.left < box.left - 1) bad.push(`x: ${el.tagName.toLowerCase()} "${text}"`);
    else if (r.bottom > box.bottom + 1) bad.push(`y: ${el.tagName.toLowerCase()} "${text}"`);
    else if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'hidden' && !el.classList.contains('truncate')) bad.push(`clip: ${el.tagName.toLowerCase()} "${text}"`);
  }
  return [...new Set(bad)].slice(0, 6);
};

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--mode', MODE, '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
let failed = false;
try {
  await waitFor(BASE);
  const browser = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  const probeCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ids = await slideIds(await probeCtx.newPage());
  await probeCtx.close();
  console.log(`${ids.length} slides: ${ids.join(', ')}`);

  if (!SKIP_SHOTS && !PERF_ONLY) for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 700 ? 2 : 1, hasTouch: w < 700 });
    const page = await ctx.newPage();
    for (const [i, id] of ids.entries()) {
      await open(page, id);
      await page.waitForTimeout(3200); // entrance motion, stamps and the #1 flood settle by ~3 s
      await page.screenshot({ path: path.join(OUT, `${String(i + 1).padStart(2, '0')}-${id}-${w}x${h}.png`) });
    }
    await ctx.close();
  }

  // 320 px: nothing may overflow the slide.
  const overflow: string[] = [];
  if (!PERF_ONLY) {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, hasTouch: true });
    const page = await ctx.newPage();
    await page.emulateMedia({ reducedMotion: 'reduce' }); // final layout, no motion offsets
    for (const [i, id] of ids.entries()) {
      await open(page, id);
      await page.waitForTimeout(900);
      const bad = await page.evaluate(overflowProbe);
      if (bad.length) { overflow.push(`${id}: ${bad.join(' | ')}`); failed = true; }
      if (!SKIP_SHOTS) await page.screenshot({ path: path.join(OUT, `${String(i + 1).padStart(2, '0')}-${id}-320x640.png`) });
    }
    await ctx.close();
  }

  // Frame strips: paper -> color moment, and color -> paper.
  const pairs: [string, string][] = [['where-it-started', 'contributions'], ['contributions', 'coding-clock'], ['summary', 'club']];
  const strips = pairs.filter(([a, b]) => ids.includes(a) && ids.includes(b));
  if (!PERF_ONLY) for (const [from, to] of strips) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await open(page, from);
    await page.waitForTimeout(2500);
    const frames: Buffer[] = [];
    const goTo = () => page.evaluate((t) => { location.hash = `#/s/${t}`; }, to);
    await goTo();
    const t0 = Date.now();
    for (let i = 0; i < 8; i++) {
      frames.push(await page.screenshot());
      await page.waitForTimeout(Math.max(0, t0 + (i + 1) * 90 - Date.now()));
    }
    const fw = 195, fh = 422;
    const resized = await Promise.all(frames.map((f) => sharp(f).resize(fw, fh).png().toBuffer()));
    await sharp({ create: { width: fw * resized.length + 6 * (resized.length - 1), height: fh, channels: 3, background: '#0b0b0b' } })
      .composite(resized.map((input, i) => ({ input, left: i * (fw + 6), top: 0 })))
      .png().toFile(path.join(OUT, `strip-${from}-to-${to}.png`));
    await ctx.close();
  }

  // Page-turn cost: every forward turn, RUNS fresh passes, phone viewport, 4x CPU throttle.
  // Per turn and run we keep the longest task (0 if none over 50 ms) and a breakdown of the
  // longest animation frame: script, style+layout+paint, and work before rendering.
  type Frame = { dur: number; script: number; render: number; pre: number; top: string };
  const perTurn = new Map<string, { lt: number[]; frames: Frame[] }>();
  for (let run = 0; run < RUNS; run++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __lt: number[]; __loaf: unknown[] };
      w.__lt = []; w.__loaf = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lt.push(e.duration); }).observe({ type: 'longtask', buffered: true });
      try {
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as unknown as { duration: number; startTime: number; renderStart: number; styleAndLayoutStart: number; scripts: { duration: number; invoker: string; sourceFunctionName: string }[] }[]) {
            const end = e.startTime + e.duration;
            const script = e.scripts.reduce((x, sc) => x + sc.duration, 0);
            const render = e.styleAndLayoutStart ? end - e.styleAndLayoutStart : 0;
            const pre = e.renderStart && e.styleAndLayoutStart ? e.styleAndLayoutStart - e.renderStart : 0;
            const big = [...e.scripts].sort((p, q) => q.duration - p.duration)[0];
            w.__loaf.push({ dur: e.duration, script, render, pre, top: big ? `${big.invoker || big.sourceFunctionName} ${Math.round(big.duration)}` : '' });
          }
        }).observe({ type: 'long-animation-frame', buffered: true });
      } catch { /* not supported */ }
    });
    await open(page, ids[0]!);
    await page.locator('.wr-stage[data-warm="done"]').waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    for (const id of ids.slice(1)) {
      await page.evaluate(() => { const w = window as unknown as { __lt: number[]; __loaf: unknown[] }; w.__lt = []; w.__loaf = []; });
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(1400);
      const { lt, loaf } = await page.evaluate(() => { const w = window as unknown as { __lt: number[]; __loaf: Frame[] }; return { lt: w.__lt, loaf: w.__loaf }; });
      const t = perTurn.get(id) ?? { lt: [], frames: [] };
      t.lt.push(Math.round(Math.max(0, ...lt)));
      const worst = [...loaf].sort((p, q) => q.dur - p.dur)[0];
      if (worst) t.frames.push(worst);
      perTurn.set(id, t);
    }
    await ctx.close();
    process.stdout.write(`perf run ${run + 1}/${RUNS}
`);
  }
  const q = (xs: number[], p: number) => { const v = [...xs].sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))]!; };
  const med = (xs: number[]) => Math.round(q(xs, 0.5));
  const perf: string[] = [];
  let perfOk = true;
  for (const [id, t] of perTurn) {
    const m = q(t.lt, 0.5), p90 = q(t.lt, 0.9), mx = Math.max(...t.lt), hits = t.lt.filter((x) => x > 0).length;
    const ok = m < 50 && mx <= 100;
    if (!ok) perfOk = false;
    const pattern = hits === 0 ? 'clean' : hits === t.lt.length ? 'EVERY RUN' : `${hits}/${t.lt.length} runs`;
    const fr = t.frames.length ? `frame med ${med(t.frames.map((f) => f.dur))} (script ${med(t.frames.map((f) => f.script))}, style/layout/paint ${med(t.frames.map((f) => f.render))}, pre-render ${med(t.frames.map((f) => f.pre))})` : '';
    perf.push(`${ok ? ' ' : '!'} -> ${id.padEnd(18)} med ${String(m).padStart(3)}  p90 ${String(p90).padStart(3)}  max ${String(mx).padStart(3)}  ${pattern.padEnd(10)} ${fr}`);
  }
  await browser.close();

  const report = [
    `slides: ${ids.length}`,
    `overflow at 320 px: ${overflow.length ? `\n  ${overflow.join('\n  ')}` : 'none'}`,
    `page turns, longest task per turn over ${RUNS} runs (ms; 0 = nothing over 50), 4x throttle, 390x844 @3x`,
    NO_PERF ? 'page-turn timing: skipped (--no-perf)' : `target: median < 50 and no run > 100 on every turn -> ${perfOk ? 'PASS' : 'FAIL'}`,
    ...perf,
  ].join('\n');
  fs.writeFileSync(path.join(OUT, 'qa-report.txt'), report + '\n');
  console.log(report);
  console.log(`output -> ${OUT}`);
} finally {
  server.kill();
}
if (failed) process.exit(1);
