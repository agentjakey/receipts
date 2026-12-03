// The privacy model in one place.
// A repo is shown by name only if it is public and its owner is approved, or if
// it has an explicit alias. Everything else becomes a numbered redaction bar.

export interface PrivacyRules {
  self: string;
  mode: 'redact' | 'public-only';
  showOwners: string[];
  /** nameWithOwner -> on-screen label. Aliased repos never get a link. */
  aliases: Record<string, string>;
  /** Public repos that must not be named (e.g. a collaborator owns them). */
  hide: string[];
}

export interface RepoRef { nameWithOwner: string; isPrivate: boolean }

export interface PublicRepo {
  id: string;
  label: string | null;
  url: string | null;
  redacted: boolean;
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function canName(r: RepoRef, rules: PrivacyRules): 'name' | 'alias' | 'redact' {
  if (rules.aliases[r.nameWithOwner]) return 'alias';
  if (r.isPrivate || rules.hide.includes(r.nameWithOwner)) return 'redact';
  const owner = r.nameWithOwner.split('/')[0]!;
  return owner === rules.self || rules.showOwners.includes(owner) ? 'name' : 'redact';
}

/** Maps repos to public identities. Redacted ids are rank-based and carry no trace of the name. */
export class Redactor {
  private map = new Map<string, PublicRepo>();
  private n = 0;
  constructor(private rules: PrivacyRules) {}

  /** Call in a stable order (e.g. by commits desc) so redaction numbers are stable. */
  ref(r: RepoRef): PublicRepo | null {
    const hit = this.map.get(r.nameWithOwner);
    if (hit) return hit;
    const how = canName(r, this.rules);
    // Public-only: no private repo in any form, neither a redaction bar nor an alias.
    if (how !== 'name' && this.rules.mode === 'public-only') return null;
    let out: PublicRepo;
    if (how === 'name') {
      const [owner, name] = r.nameWithOwner.split('/') as [string, string];
      out = { id: slug(owner === this.rules.self ? name : `${owner}-${name}`), label: name, url: `https://github.com/${r.nameWithOwner}`, redacted: false };
    } else if (how === 'alias') {
      const label = this.rules.aliases[r.nameWithOwner]!;
      out = { id: slug(label), label, url: null, redacted: false };
    } else {
      out = { id: `redacted-${++this.n}`, label: null, url: null, redacted: true };
    }
    this.map.set(r.nameWithOwner, out);
    return out;
  }
}
