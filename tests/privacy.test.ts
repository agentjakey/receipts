import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Redactor, canName, type PrivacyRules } from '../src/lib/privacy.ts';
import { snapshotSchema } from '../src/data/schema.ts';
import { buildDenylist, scanText } from '../scripts/lib/scan-core.ts';
import { target } from '../scripts/lib/common.ts';
import { loadRules } from '../scripts/lib/rules.ts';

const rules: PrivacyRules = { self: 'me', mode: 'redact', showOwners: ['school-org'], aliases: { 'me/secret-client': 'Client Portal' }, hide: ['pal/public-thing'] };

describe('redaction', () => {
  it('names public repos of approved owners only', () => {
    expect(canName({ nameWithOwner: 'me/open', isPrivate: false }, rules)).toBe('name');
    expect(canName({ nameWithOwner: 'school-org/hw', isPrivate: false }, rules)).toBe('name');
    expect(canName({ nameWithOwner: 'stranger/open', isPrivate: false }, rules)).toBe('redact');
    expect(canName({ nameWithOwner: 'pal/public-thing', isPrivate: false }, rules)).toBe('redact');
    expect(canName({ nameWithOwner: 'me/hidden', isPrivate: true }, rules)).toBe('redact');
    expect(canName({ nameWithOwner: 'me/secret-client', isPrivate: true }, rules)).toBe('alias');
  });
  it('redacted ids carry no trace of the name, aliases get no link', () => {
    const r = new Redactor(rules);
    const a = r.ref({ nameWithOwner: 'me/hidden-zephyr', isPrivate: true })!;
    const b = r.ref({ nameWithOwner: 'me/secret-client', isPrivate: true })!;
    const c = r.ref({ nameWithOwner: 'me/open', isPrivate: false })!;
    expect(a).toEqual({ id: 'redacted-1', label: null, url: null, redacted: true });
    expect(JSON.stringify(a)).not.toMatch(/zephyr/);
    expect(b).toEqual({ id: 'client-portal', label: 'Client Portal', url: null, redacted: false });
    expect(c.url).toBe('https://github.com/me/open');
    expect(r.ref({ nameWithOwner: 'me/hidden-zephyr', isPrivate: true })!.id).toBe('redacted-1');
  });
  it('public-only mode drops private repos entirely', () => {
    const r = new Redactor({ ...rules, mode: 'public-only' });
    expect(r.ref({ nameWithOwner: 'me/hidden', isPrivate: true })).toBeNull();
    expect(r.ref({ nameWithOwner: 'me/open', isPrivate: false })).not.toBeNull();
  });
});

describe('privacy scan (fixture denylist)', () => {
  const t = target(['--fixture']);
  const r = loadRules(t);
  const deny = buildDenylist(t.raw, { rules: r.privacy, genericNames: r.genericNames, manual: r.deny, allowInFiles: r.allowInFiles });
  const values = deny.map((d) => d.value);

  it('denylist includes planted private names, owners, readme titles and manual strings', () => {
    expect(values).toContain('demo-dev/zephyr-vault-secret');
    expect(values).toContain('zephyr-vault-secret');
    expect(values).toContain('acme-internal');
    expect(values).toContain('pal-account');
    expect(values).toContain('Zephyr Vault Secret Lab');
    expect(values).toContain('Planted Client Co');
    expect(values).toContain('zephyrvaultsecret');
    expect(deny.some((d) => d.kind === 'sha')).toBe(true);
    // Public, nameable repos are not denied.
    expect(values).not.toContain('pixel-garden');
  });
  it('catches a planted name in every form', () => {
    for (const text of ['see zephyr-vault-secret here', 'https://github.com/demo-dev/zephyr-vault-secret', 'Zephyr Vault Secret is cool', 'built for Planted Client Co', 'by @pal-account', 'mail me at a.person' + '@' + 'mailhost.dev', 'reserved ok: ' + 'x@example.org'.replace('example.org', 'mailhost.dev')]) {
      expect(scanText('dist/x.js', text, deny).length, text).toBeGreaterThan(0);
    }
  });
  it('passes clean text, and allows the approved alias', () => {
    expect(scanText('dist/x.js', 'pixel-garden had 40 commits. Orchard Portal shipped.', deny)).toEqual([]);
  });
  it('flags private commit SHAs and messages', () => {
    const sha = deny.find((d) => d.kind === 'sha' && d.value.length === 40)!.value;
    expect(scanText('dist/a.json', `{"oid":"${sha}"}`, deny).length).toBeGreaterThan(0);
    expect(scanText('dist/a.json', `{"oid":"${sha.slice(0, 7)}"}`, deny).length).toBeGreaterThan(0);
  });
});

describe('privacy scan CLI fails the build on a planted name', () => {
  let dir: string;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-scan-')); });
  const run = (d: string) => {
    try { execFileSync(process.execPath, ['--import', 'tsx', 'scripts/privacy-scan.ts', '--dir', d], { stdio: 'pipe' }); return 0; }
    catch (e: any) { return e.status as number; }
  };
  it('exits 1 when dist contains a fixture private repo name', () => {
    fs.writeFileSync(path.join(dir, 'index.html'), '<p>Top repo: zephyr-vault-secret</p>');
    expect(run(dir)).toBe(1);
  });
  it('exits 0 on clean output', () => {
    fs.writeFileSync(path.join(dir, 'index.html'), '<p>Top repo: pixel-garden</p>');
    expect(run(dir)).toBe(0);
  });
});

describe('demo snapshot', () => {
  const snapPath = 'data/public/snapshot.demo.json';
  it('validates and never mentions fixture private names', () => {
    expect(fs.existsSync(snapPath), 'run npm run demo:data first').toBe(true);
    const text = fs.readFileSync(snapPath, 'utf8');
    expect(snapshotSchema.safeParse(JSON.parse(text)).success).toBe(true);
    for (const bad of ['zephyr', 'Zephyr', 'acme-internal', 'ledger-quiet-tool', 'pal-account', 'shared-sketch', 'Planted Client Co', 'client-orchard-portal']) expect(text).not.toContain(bad);
    expect(text).toContain('Orchard Portal');
  });
});

describe('em dash check fails the build', () => {
  const run = (d: string) => {
    try { execFileSync(process.execPath, ['--import', 'tsx', 'scripts/check-emdash.ts', '--dir', d], { stdio: 'pipe' }); return 0; }
    catch (e: any) { return e.status as number; }
  };
  it('exits 1 on a planted em dash, 0 on clean text', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-em-'));
    fs.writeFileSync(path.join(d, 'copy.md'), `one ${String.fromCharCode(0x2014)} two`);
    expect(run(d)).toBe(1);
    fs.writeFileSync(path.join(d, 'copy.md'), 'one, two');
    expect(run(d)).toBe(0);
  });
});
