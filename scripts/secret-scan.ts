// Secret scan with gitleaks (pinned 8.30.1, same version as CI).
//   npm run secrets              scan the git history
//   npm run secrets -- --staged  scan staged changes (pre-commit)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fail } from './lib/common.ts';

function findGitleaks(): string {
  try { execFileSync('gitleaks', ['version'], { stdio: 'ignore' }); return 'gitleaks'; } catch { /* not on PATH */ }
  if (process.platform === 'win32') {
    const base = path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages');
    const dir = fs.existsSync(base) ? fs.readdirSync(base).find((d) => d.startsWith('Gitleaks.Gitleaks')) : undefined;
    if (dir) return path.join(base, dir, 'gitleaks.exe');
  }
  return fail('gitleaks not found. Install it: winget install Gitleaks.Gitleaks (Windows) or brew install gitleaks (macOS).');
}

const bin = findGitleaks();
const staged = process.argv.includes('--staged');
const hasCommits = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { stdio: 'ignore' }).status === 0;
const args = staged || !hasCommits
  ? ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--config', '.gitleaks.toml']
  : ['git', '--redact', '--no-banner', '--config', '.gitleaks.toml'];
const r = spawnSync(bin, args, { stdio: 'inherit' });
if (r.status !== 0) fail('gitleaks found something (or failed). Nothing was printed in clear.');
console.log('secret scan ok');
