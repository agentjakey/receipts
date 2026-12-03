// Share cards: render /?share=<kind> from the built site (same public snapshot) and save
// PNGs into dist/share/. Runs after `vite build`. Needs the Playwright Chromium browser.
//   story 1080x1920, square 1080x1350, og 1200x627 (the link preview)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { fail } from './lib/common.ts';
import { assertNoToken } from './lib/no-token.ts';

assertNoToken('share cards');

const MODE = process.argv.includes('--fixture') ? 'demo' : 'production';
const SIZES = { story: [1080, 1920], square: [1080, 1350], og: [1200, 627] } as const;
const PORT = 4177, BASE = `http://127.0.0.1:${PORT}${process.env.WRAPPED_BASE || '/'}`;
const OUT = path.resolve('dist/share');

if (!fs.existsSync('dist/index.html')) fail('share: run vite build first (dist/ is missing)');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--mode', MODE, '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
try {
  let up = false;
  for (let t = 0; t < 160 && !up; t++) { try { up = (await fetch(BASE)).ok; } catch { /* not yet */ } if (!up) await new Promise((r) => setTimeout(r, 250)); }
  if (!up) fail('share: preview server did not start');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [kind, [w, h]] of Object.entries(SIZES)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${BASE}?share=${kind}`);
    await page.locator('html[data-share-ready]').waitFor({ timeout: 15000 });
    const png = await page.locator(`[data-share="${kind}"]`).screenshot();
    // Re-encode through sharp: strips any metadata, keeps a clean sRGB PNG.
    await sharp(png).png({ compressionLevel: 9 }).toFile(path.join(OUT, `${kind}.png`));
    await ctx.close();
  }
  await browser.close();
  console.log(`share cards -> ${path.relative('.', OUT)} (${Object.keys(SIZES).join(', ')})`);
} finally {
  server.kill();
}
