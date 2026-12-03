// The GitHub Actions build, in two separate steps of .github/workflows/wrapped.yml:
//   npx tsx scripts/pages-build.ts collect   the only step that gets a GitHub token
//   npx tsx scripts/pages-build.ts build     runs with no token in its environment
// It picks the demo or your data, and checks that the output is the built site only.
//
// Log rule: Actions logs on public repos are public. When a private-capable token is in
// use (the WRAPPED_TOKEN secret in redact mode), collect runs silently and prints only ok
// or failed. Without it, only public data is ever read, and the normal (CI-safe) logs show.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import config from '../wrapped.config.ts';
import { TOKEN_VARS, tokensVisible } from './lib/no-token.ts';

const phase = process.argv[2];
const placeholder = !config.user.login || /^your-/.test(config.user.login);
const privateToken = process.env.WRAPPED_TOKEN_SET === 'true';
const quiet = phase === 'collect' && privateToken && config.privacyMode === 'redact';
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function step(name: string, args: string[], env: NodeJS.ProcessEnv) {
  const t0 = Date.now();
  const r = spawnSync(npm, args, { env, stdio: quiet ? 'pipe' : 'inherit', shell: process.platform === 'win32', encoding: 'utf8' });
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  if (r.status !== 0) {
    console.log(`x ${name} failed after ${secs}s.${quiet ? ' Output is hidden because this run could read private data. Run the same step on your machine to see why.' : ''}`);
    process.exit(1);
  }
  console.log(`ok ${name} (${secs}s)`);
}

if (phase === 'collect') {
  if (placeholder) { console.log('user.login is still the placeholder: nothing to collect, the demo user will be built. Set it in wrapped.config.ts to build yours.'); process.exit(0); }
  console.log(`collecting for ${config.user.login}, privacy mode ${config.privacyMode}, ${privateToken ? 'with your WRAPPED_TOKEN' : 'with the workflow token (public data only)'}`);
  step('collect', ['run', 'collect'], { ...process.env, CI: 'true' });
} else if (phase === 'build') {
  // No token may reach Vite, Playwright or any dependency. The workflow already leaves
  // them out of this step; fail loudly if one shows up anyway, then strip them regardless.
  const seen = tokensVisible();
  if (seen.length) { console.log(`x a GitHub token is visible to the build step (${seen.join(', ')}); refusing to build.`); process.exit(1); }
  const env: NodeJS.ProcessEnv = { ...process.env, CI: 'true' };
  for (const k of TOKEN_VARS) delete env[k];
  step(placeholder ? 'demo build' : 'build', ['run', placeholder ? 'build:demo' : 'build'], env);
  // GitHub Pages ignores host header files (the CSP ships as a meta tag), so leave them out.
  for (const f of ['_headers', 'vercel.json']) fs.rmSync(path.join('dist', f), { force: true });
  // The Pages artifact is the built site only. Belt and braces: no data file in it.
  const bad: string[] = [];
  const walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(ya?ml|xml|map)$/.test(f.name) || f.name.endsWith('.json')) bad.push(p); } };
  walk('dist');
  if (bad.length) { console.log(`x dist/ holds ${bad.length} data or source map file(s); refusing to publish.`); process.exit(1); }
  console.log('ok dist/ is the built site only, and the build saw no token');
} else {
  console.log('usage: tsx scripts/pages-build.ts collect|build');
  process.exit(2);
}
