import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import config from '../../wrapped.config.ts';

export interface Target {
  fixture: boolean;
  login: string;
  displayName: string;
  raw: string;
  content: string;
  derived: string;
  snapshot: string;
}

/** `--fixture` switches every path to the synthetic demo user. */
export function target(argv = process.argv): Target {
  const fixture = argv.includes('--fixture');
  return fixture
    ? { fixture, login: config.fixture.login, displayName: config.fixture.displayName, raw: config.fixture.raw, content: config.fixture.content, derived: 'data/derived/stats.demo.json', snapshot: config.fixture.snapshot }
    : { fixture, login: config.user.login, displayName: config.user.displayName, raw: config.paths.raw, content: config.paths.content, derived: config.paths.derived, snapshot: config.paths.snapshot };
}

export const readJson = <T = any>(p: string): T => JSON.parse(fs.readFileSync(p, 'utf8')) as T;

export function readJsonIf<T = any>(p: string): T | null {
  return fs.existsSync(p) ? readJson<T>(p) : null;
}

export function readYamlIf<T = any>(p: string): T | null {
  return fs.existsSync(p) ? (YAML.parse(fs.readFileSync(p, 'utf8')) as T) : null;
}

export function writeJson(p: string, v: unknown) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 1) + '\n');
}

/** Safe file name for a repo's cache entry. Owner logins cannot contain "_", so "__" splits cleanly. */
export const repoFile = (nameWithOwner: string) => nameWithOwner.replace(/[^A-Za-z0-9._-]/g, '__');
export const repoFromFile = (file: string) => file.replace(/\.json$/, '').replace('__', '/');

export function listJson(dir: string): string[] {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
}

export function fail(msg: string): never {
  console.error(`\n  x ${msg}\n`);
  process.exit(1);
}
