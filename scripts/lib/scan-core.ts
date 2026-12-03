// Denylist construction and scanning. Pure functions, so tests can plant names.
import fs from 'node:fs';
import path from 'node:path';
import { canName, type PrivacyRules } from '../../src/lib/privacy.ts';
import { listJson, readJson, repoFromFile } from './common.ts';

export type Kind = 'repo' | 'name' | 'normalized' | 'owner' | 'sha' | 'message' | 'readme' | 'manual' | 'email';

export interface DenyEntry {
  kind: Kind;
  value: string;
  /** Path prefixes where this entry is allowed (e.g. fixture data). */
  allowIn: string[];
}

export interface Finding { file: string; kind: Kind; value: string; line: number }

export interface DenyOptions {
  rules: PrivacyRules;
  genericNames: string[];
  manual: string[];
  allowInFiles: Record<string, string[]>;
  /** Normalized names that are approved on screen (e.g. an org's public program name). */
  allowNormalized?: string[];
  allowIn?: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Repo names GitHub itself gives meaning to. They say nothing about a private repo, and
 *  `.github` is also a folder in every project, so they never go on the list as names. */
const GITHUB_SPECIAL = new Set(['.github', '.github-private', 'docs', 'website']);

export function buildDenylist(rawDir: string, opt: DenyOptions): DenyEntry[] {
  const out: DenyEntry[] = [];
  const base = opt.allowIn ?? [];
  const add = (kind: Kind, value: string) => {
    const v = value.trim();
    if (!v) return;
    out.push({ kind, value: v, allowIn: [...base, ...(opt.allowInFiles[v] ?? [])] });
  };
  if (!fs.existsSync(path.join(rawDir, 'repos-all.json'))) return out;

  const repos: any[] = readJson(path.join(rawDir, 'repos-all.json'));
  const nameable = new Set<string>();
  const hidden: any[] = [];
  for (const r of repos) {
    const how = canName({ nameWithOwner: r.nameWithOwner, isPrivate: r.isPrivate }, opt.rules);
    if (how === 'name') nameable.add(r.nameWithOwner); else hidden.push({ ...r, how });
  }
  const publicNames = new Set([...nameable].map((n) => n.split('/')[1]!));
  const aliasNorm = new Set(Object.values(opt.rules.aliases).map(norm));
  const allowNorm = new Set((opt.allowNormalized ?? []).map(norm));
  const generic = new Set(opt.genericNames.map((g) => g.toLowerCase()));

  for (const r of hidden) {
    const name: string = r.name ?? r.nameWithOwner.split('/')[1];
    add('repo', r.nameWithOwner);
    const aliasSlug = r.how === 'alias' && aliasNorm.has(norm(name));
    if (!publicNames.has(name) && !generic.has(name.toLowerCase()) && !GITHUB_SPECIAL.has(name.toLowerCase()) && name.length >= 3 && !aliasSlug) add('name', name);
    const n = norm(name);
    if (r.how !== 'alias' && n.length >= 8 && !generic.has(name.toLowerCase()) && !allowNorm.has(n) && ![...publicNames].some((p) => norm(p) === n)) add('normalized', n);
    const readme = path.join(rawDir, 'readme', `${r.nameWithOwner.replace(/[^A-Za-z0-9._-]/g, '__')}.json`);
    if (fs.existsSync(readme)) {
      const text: string = readJson(readme).text ?? '';
      const h = text.match(/^#\s+(.+)$/m)?.[1]?.replace(/[*_`[\]]/g, '').trim();
      // A title that is also a public repo's name is public already.
      if (h && h.length >= 8 && !generic.has(h.toLowerCase()) && !aliasNorm.has(norm(h)) && !allowNorm.has(norm(h)) && ![...publicNames].some((p) => norm(p) === norm(h))) add('readme', h);
    }
  }
  const owners = new Set(repos.map((r) => r.owner.login as string));
  for (const o of owners) if (o !== opt.rules.self && !opt.rules.showOwners.includes(o)) add('owner', o);

  // Commits from repos that cannot be named: SHAs and distinctive headlines.
  const publicHeadlines = new Set<string>();
  const hiddenCommits: { oid: string; headline: string }[] = [];
  for (const dir of ['commits', 'commits-branches']) {
    for (const f of listJson(path.join(rawDir, dir))) {
      const repo = repoFromFile(f);
      for (const c of readJson(path.join(rawDir, dir, f)).nodes ?? []) {
        if (nameable.has(repo)) publicHeadlines.add(c.messageHeadline);
        else hiddenCommits.push({ oid: c.oid, headline: c.messageHeadline ?? '' });
      }
    }
  }
  const seen = new Set<string>();
  for (const c of hiddenCommits) {
    if (!seen.has(c.oid)) { seen.add(c.oid); add('sha', c.oid); add('sha', c.oid.slice(0, 7)); }
    if (c.headline.length >= 24 && !publicHeadlines.has(c.headline) && !seen.has('m:' + c.headline)) { seen.add('m:' + c.headline); add('message', c.headline); }
  }
  for (const m of opt.manual) add('manual', m);
  return out;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

export function scanText(file: string, text: string, deny: DenyEntry[], allowedEmails: string[] = []): Finding[] {
  const out: Finding[] = [];
  const lower = text.toLowerCase();
  const normalized = norm(text);
  const lineOf = (i: number) => text.slice(0, i).split('\n').length;
  const allowed = (e: DenyEntry) => e.allowIn.some((p) => file === p || file.startsWith(p.endsWith('/') ? p : p + '/') || path.basename(file) === p);
  for (const e of deny) {
    if (allowed(e)) continue;
    let idx = -1;
    switch (e.kind) {
      case 'repo': case 'manual': case 'readme': case 'owner': {
        if (e.kind === 'owner') { const m = new RegExp(`(?<![A-Za-z0-9-])${esc(e.value)}(?![A-Za-z0-9-])`, 'i').exec(text); idx = m ? m.index : -1; }
        else idx = lower.indexOf(e.value.toLowerCase());
        break;
      }
      case 'name': { const m = new RegExp(`(?<![A-Za-z0-9_-])${esc(e.value)}(?![A-Za-z0-9_-])`).exec(text); idx = m ? m.index : -1; break; }
      case 'sha': { const m = new RegExp(`(?<![0-9a-f])${e.value}(?![0-9a-f])`, 'i').exec(text); idx = m ? m.index : -1; break; }
      case 'message': idx = text.indexOf(e.value); break;
      case 'normalized': if (normalized.includes(e.value)) { out.push({ file, kind: e.kind, value: e.value, line: 0 }); } continue;
      default: break;
    }
    if (idx >= 0) out.push({ file, kind: e.kind, value: e.value, line: lineOf(idx) });
  }
  for (const m of text.matchAll(EMAIL)) {
    const v = m[0];
    if (allowedEmails.includes(v.toLowerCase())) continue;
    if (/@(?:[a-z0-9-]+\.)*example\.(?:com|org|net)$|\.test$|\.invalid$/i.test(v)) continue; // reserved, RFC 2606
    if (/\.(png|jpe?g|svg|webp|gif|woff2?)$/i.test(v)) continue; // e.g. "icon@2x.png"
    out.push({ file, kind: 'email', value: v, line: lineOf(m.index ?? 0) });
  }
  return out;
}

const TEXT_EXT = /\.(html?|js|mjs|cjs|ts|tsx|jsx|css|json|ya?ml|md|txt|svg|xml|toml|map|webmanifest)$|(^|\/)(_headers|_redirects|LICENSE|\.gitignore|\.nvmrc)$/i;

export function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

export function scanFiles(files: string[], deny: DenyEntry[], root = process.cwd(), allowedEmails: string[] = []): Finding[] {
  const out: Finding[] = [];
  for (const f of files) {
    const rel = path.relative(root, f).split(path.sep).join('/');
    if (!TEXT_EXT.test(rel)) continue;
    out.push(...scanText(rel, fs.readFileSync(f, 'utf8'), deny, allowedEmails));
  }
  return out;
}
