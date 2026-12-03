// Deploy the built site to Vercel: only dist/ is uploaded (the scanned static output),
// never the source, the raw cache or the content files.
//   npm run build                      # always first
//   npm run deploy:vercel              # preview deployment (protected by Vercel Authentication)
//   npm run deploy:vercel -- --prod    # production, only when you mean it
// The project link lives in .vercel/ at the repo root (gitignored) and is copied into
// dist/.vercel/ for each deploy, because the build wipes dist/.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fail } from './lib/common.ts';

const prod = process.argv.includes('--prod');
if (!fs.existsSync('dist/index.html')) fail('No dist/. Run `npm run build` first.');
if (!fs.existsSync('dist/vercel.json')) fail('dist/vercel.json is missing (headers). Rebuild.');
if (!fs.existsSync('.vercel/project.json')) fail('Not linked. Run: npx vercel link --cwd dist --project <name>, then move dist/.vercel to the repo root (see DEPLOY.md).');

// The scans again, on exactly what is about to leave the machine.
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/privacy-scan.ts'], { stdio: 'inherit' });
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/check-emdash.ts'], { stdio: 'inherit' });

fs.mkdirSync('dist/.vercel', { recursive: true });
fs.copyFileSync('.vercel/project.json', path.join('dist/.vercel', 'project.json'));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const r = spawnSync(npx, ['vercel', 'deploy', '--cwd', 'dist', '--yes', ...(prod ? ['--prod'] : [])], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
