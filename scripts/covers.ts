// Render every shown repo's generative cover to a static PNG in public/covers/, so the
// page loads covers as same-origin images (CSP img-src 'self', no data: URIs). PNG over
// SVG: raster images decode off the main thread; SVG images render on it at first paint.
// Redacted repos never get a cover. The folder is regenerated from scratch each run.
import fs from 'node:fs';
import path from 'node:path';
import { cover, type CoverStyle } from '../src/lib/cover.ts';
import sharp from 'sharp';
import { readJson, target } from './lib/common.ts';

const t = target(process.argv);
const snap = readJson(t.snapshot);
const out = path.join('public', 'covers');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

type Ref = { id: string; redacted: boolean; language: string | null };
const refs = new Map<string, Ref>();
const add = (r: Ref | null | undefined) => { if (r && !r.redacted) refs.set(r.id, r); };
for (const r of snap.repos.top) add(r);
for (const r of snap.sprintRepos) add(r);
for (const a of snap.albums) for (const r of a.tracks) add(r);
// Album sleeves: seeded by the album id (a public group name from content/privacy.yaml).
for (const a of snap.albums) refs.set(`album-${a.id}`, { id: `album-${a.id}`, redacted: false, language: null });

const styles: CoverStyle[] = ['ink', 'color'];
await Promise.all([...refs.values()].flatMap((r) => styles.map((s) =>
  sharp(Buffer.from(cover(r.id, r.language, s, 240).svg)).png({ compressionLevel: 9, palette: true }).toFile(path.join(out, `${r.id}-${s}.png`)))));
console.log(`covers -> ${out} (${refs.size} repos x ${styles.length} styles)`);
