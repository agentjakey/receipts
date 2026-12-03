// Deploy the built site to Cloudflare Pages by Direct Upload. Only the scanned static
// output leaves the machine: dist/ is copied to .deploy/ (gitignored) without
// vercel.json (that file is for Vercel), checked again, and uploaded with wrangler.
//   npm run build                              # always first
//   npm run deploy -- --branch <name>          # preview deployment (its own hash URL)
//   npm run deploy -- --prod                   # production (branch main)
// Project name: --project <name>, default the "name" in package.json.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fail } from './lib/common.ts';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
const prod = process.argv.includes('--prod');
const branch = prod ? 'main' : arg('--branch');
const project = arg('--project') ?? (JSON.parse(fs.readFileSync('package.json', 'utf8')).name as string);
if (!branch) fail('Pass --branch <name> for a preview, or --prod for production.');
if (!prod && branch === 'main') fail('Branch main is production. Use --prod if you mean it.');
if (!fs.existsSync('dist/index.html')) fail('No dist/. Run `npm run build` first.');
if (!fs.existsSync('dist/_headers')) fail('dist/_headers is missing (security headers). Rebuild.');

// Scans again, on exactly what is about to be uploaded.
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/privacy-scan.ts'], { stdio: 'inherit' });
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/check-emdash.ts'], { stdio: 'inherit' });

const OUT = '.deploy';
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync('dist', OUT, { recursive: true, filter: (src) => !['vercel.json', '.vercel'].includes(path.basename(src)) });

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const r = spawnSync(npx, ['wrangler', 'pages', 'deploy', OUT, '--project-name', project, '--branch', branch, '--commit-dirty=true'], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
