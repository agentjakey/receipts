// Fails if the em dash character (U+2014) appears in any tracked file or in dist/.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { walk } from './lib/scan-core.ts';

const EM = String.fromCharCode(0x2014); // built at runtime so this file never contains the character
const SKIP = /\.(png|jpe?g|webp|gif|woff2?|ico|mp3|ogg|wav)$/i;
const argv = process.argv;
const dirArg = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : null;

const files = dirArg
  ? walk(dirArg)
  : [...execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean).filter((f) => fs.existsSync(f)), ...walk('dist')];

const hits: string[] = [];
for (const f of files) {
  if (SKIP.test(f)) continue;
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => { if (l.includes(EM)) hits.push(`${path.relative(process.cwd(), f).split(path.sep).join('/')}:${i + 1}`); });
}
if (hits.length) {
  console.error(`\n  x em dash found in ${hits.length} place(s):`);
  for (const h of hits.slice(0, 40)) console.error(`    ${h}`);
  process.exit(1);
}
console.log(`em dash check ok: ${files.length} files`);
