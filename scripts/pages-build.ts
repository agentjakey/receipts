// The whole GitHub Actions build, in one place: picks demo or your data, collects,
// builds for the Pages subpath, and checks the output. Run by .github/workflows/wrapped.yml.
//
// Log rule: Actions logs on public repos are public. When a private-capable token is in
// use (the WRAPPED_TOKEN secret), every step runs silently and only prints ok or failed.
// Without it, only public data is ever read, and the normal (already CI-safe) logs show.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import config from '../wrapped.config.ts';

const env = { ...process.env, CI: 'true' };
const placeholder = !config.user.login || /^your-/.test(config.user.login);
const privateToken = process.env.WRAPPED_TOKEN_SET === 'true';
const quiet = privateToken && config.privacyMode === 'redact';

function step(name: string, cmd: string, args: string[]) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { env, stdio: quiet ? 'pipe' : 'inherit', shell: process.platform === 'win32', encoding: 'utf8' });
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  if (r.status !== 0) {
    console.log(`x ${name} failed after ${secs}s.${quiet ? ' Output is hidden because this run could read private data. Run the same step on your machine to see why.' : ''}`);
    process.exit(1);
  }
  console.log(`ok ${name} (${secs}s)`);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
console.log(placeholder
  ? 'user.login is still the placeholder: building the demo user. Set it in wrapped.config.ts to build yours.'
  : `building ${config.user.login}'s Wrapped, privacy mode ${config.privacyMode}, ${privateToken ? 'with your WRAPPED_TOKEN' : 'with the workflow token (public data only)'}`);

if (placeholder) {
  step('demo build', npm, ['run', 'build:demo']);
} else {
  step('collect', npm, ['run', 'collect']);
  step('build', npm, ['run', 'build']);
}

// The Pages artifact is the built site only. Belt and braces: nothing from data/ in it.
const bad: string[] = [];
const walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(ya?ml|xml)$/.test(f.name) || (f.name.endsWith('.json') && f.name !== 'vercel.json')) bad.push(p); } };
walk('dist');
if (bad.length) { console.log(`x dist/ holds ${bad.length} data file(s); refusing to publish.`); process.exit(1); }
console.log('ok dist/ is the built site only');
