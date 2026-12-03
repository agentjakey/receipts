// Before `vite build`: regenerate the snapshot if a raw cache exists (your machine),
// otherwise use the committed snapshot (CI, Vercel, Cloudflare Pages).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import config from '../wrapped.config.ts';
import { fail } from './lib/common.ts';
import { assertNoToken } from './lib/no-token.ts';

assertNoToken('prebuild');

if (fs.existsSync(path.join(config.paths.raw, 'meta.json'))) {
  for (const s of ['derive', 'publish']) execFileSync(process.execPath, ['--import', 'tsx', `scripts/${s}.ts`], { stdio: 'inherit' });
} else if (!fs.existsSync(config.paths.snapshot)) {
  fail(`No ${config.paths.snapshot} and no raw cache. Run \`npm run collect\` (needs gh auth), or \`npm run demo\` for the fixture.`);
} else {
  console.log(`using committed ${config.paths.snapshot}`);
}
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/covers.ts'], { stdio: 'inherit' });
