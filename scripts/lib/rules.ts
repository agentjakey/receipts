import path from 'node:path';
import config from '../../wrapped.config.ts';
import type { PrivacyRules } from '../../src/lib/privacy.ts';
import { readYamlIf, type Target } from './common.ts';

export interface AlbumDef { id: string; title: string; repos: string[] }

export interface LoadedRules {
  privacy: PrivacyRules;
  albums: AlbumDef[];
  /** album id -> private members (count only) */
  albumMembers: Record<string, string[]>;
  approvedMessages: string[];
  genericNames: string[];
  deny: string[];
  allowInFiles: Record<string, string[]>;
  /** Hidden names whose normalized form is approved on screen as a program name. */
  allowNormalized: string[];
}

/** config.privacyMode, or `--privacy public-only|redact` on the command line (for testing a mode). */
export function privacyMode(argv = process.argv, fixture = false): 'redact' | 'public-only' {
  const i = argv.indexOf('--privacy');
  // The demo user always shows redaction (its private repos are fictional), whatever your mode.
  const v = i >= 0 ? argv[i + 1] : fixture ? 'redact' : config.privacyMode;
  if (v !== 'redact' && v !== 'public-only') throw new Error(`--privacy must be redact or public-only, got ${v}`);
  return v;
}

export function loadRules(t: Target): LoadedRules {
  const pub = readYamlIf<any>(path.join(t.content, 'privacy.yaml')) ?? {};
  const loc = readYamlIf<any>(path.join(t.content, 'privacy.local.yaml')) ?? {};
  return {
    privacy: {
      self: t.login,
      mode: privacyMode(process.argv, t.fixture),
      showOwners: config.showOwners,
      aliases: { ...(pub.aliases ?? {}), ...(loc.aliases ?? {}) },
      hide: [...(pub.hide ?? []), ...(loc.hide ?? [])],
    },
    albums: pub.albums ?? [],
    albumMembers: loc.album_members ?? {},
    approvedMessages: pub.approved_messages ?? [],
    genericNames: loc.generic_names ?? [],
    deny: [...(pub.deny ?? []), ...(loc.deny ?? [])],
    allowInFiles: { ...(pub.allow_in_files ?? {}), ...(loc.allow_in_files ?? {}) },
    allowNormalized: [...(pub.allow_normalized ?? []), ...(loc.allow_normalized ?? [])],
  };
}
