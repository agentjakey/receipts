// Fails (exit 1) if any denylisted string appears in dist/ or in any tracked file.
//   npm run scan:privacy               dist/ + tracked files
//   npm run scan:privacy -- --dir X    scan one directory (used by tests)
// The denylist is built from the real raw cache when present (local only) plus
// the fixture cache (always), so CI checks the fixture's planted private names.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import config from '../wrapped.config.ts';
import { buildDenylist, scanFiles, walk, type DenyEntry } from './lib/scan-core.ts';
import { target } from './lib/common.ts';
import { loadRules } from './lib/rules.ts';

const argv = process.argv;
const dirArg = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : null;

function denyFor(fixture: boolean): DenyEntry[] {
  const t = target(fixture ? ['--fixture'] : []);
  const r = loadRules(t);
  return buildDenylist(t.raw, {
    rules: r.privacy,
    genericNames: r.genericNames,
    manual: r.deny,
    allowInFiles: r.allowInFiles,
    allowNormalized: r.allowNormalized,
    // Fixture names are expected inside fixture data, its generator and tests, nowhere else.
    allowIn: fixture ? [config.fixture.raw, config.fixture.content, 'tests', 'scripts/fixture.ts'] : [],
  });
}

// Two sources: the demo fixture's planted private names (always, so demo data can never
// ship by mistake) and whatever your own data hides (private repos, their owners, commit
// SHAs and messages, README titles), present once collect has run.
const demoDeny = denyFor(true);
const ownDeny = fs.existsSync(path.join(config.paths.raw, 'repos-all.json')) ? denyFor(false) : [];
const deny = [...demoDeny, ...ownDeny];

let files: string[];
let built: string[];
if (dirArg) built = files = walk(dirArg);
else {
  const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean).filter((f) => fs.existsSync(f));
  built = fs.existsSync('dist') ? walk('dist') : [];
  files = [...tracked, ...built];
}

// The built site must not carry source maps or paths from the machine or the pipeline.
const user = os.userInfo().username;
const pathLeaks: [string, RegExp][] = [
  ['source map', /sourceMappingURL=/],
  ['drive path', /\b[A-Z]:\\(?:Users|Documents|Projects|src|code)\b/i],
  ['home folder', /\/(?:Users|home)\/[\w.-]+\//],
  ['OneDrive folder', /OneDrive/i],
  ['your user folder', new RegExp(`[\\\\/]${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\\\/]`, 'i')],
  ['pipeline data path', /data\/(?:raw|derived|fixture|public)\b|privacy\.local\.yaml/],
];
const leaks: string[] = [];
for (const f of built) {
  if (f.endsWith('.map')) { leaks.push(`${f}: source map file`); continue; }
  if (!/\.(html|js|css|json|txt|xml|svg|webmanifest)$|_headers$/.test(f)) continue;
  const text = fs.readFileSync(f, 'utf8');
  for (const [what, re] of pathLeaks) if (re.test(text)) leaks.push(`${f}: ${what}`);
}
if (leaks.length) {
  console.error('\n  x privacy scan: the built site holds machine or pipeline paths\n');
  for (const l of leaks) console.error(`    ${l}`);
  process.exit(1);
}

const findings = scanFiles(files, deny);
if (findings.length) {
  console.error(`\n  x privacy scan: ${findings.length} finding(s)\n`);
  // In CI the matched text stays hidden: Actions logs on public repos are public.
  const show = (v: string) => (process.env.CI ? `(${v.length} chars, hidden in CI)` : v);
  for (const f of findings.slice(0, 40)) console.error(`    ${f.file}${f.line ? ':' + f.line : ''}  [${f.kind}] ${show(f.value)}`);
  if (findings.length > 40) console.error(`    ... and ${findings.length - 40} more`);
  process.exit(1);
}
console.log(`privacy scan ok: ${files.length} files checked against ${ownDeny.length} hidden strings from your data and ${demoDeny.length} planted in the demo data`);
