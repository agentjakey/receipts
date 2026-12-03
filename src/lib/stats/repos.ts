export interface RepoLite {
  nameWithOwner: string;
  owner: string;
  isPrivate: boolean;
  isFork: boolean;
  createdAt: string;
  language: string | null;
  languageColor: string | null;
  languages: { name: string; color: string | null; size: number }[];
  stars: number;
}

export interface RepoCount { repo: string; commits: number }

export function topRepos(counts: RepoCount[], n = 5): RepoCount[] {
  return [...counts].filter((c) => c.commits > 0).sort((a, b) => b.commits - a.commits || a.repo.localeCompare(b.repo)).slice(0, n);
}

/** Each repo's language mix by bytes, weighted by the user's commits there. Forks excluded. */
export function languageShare(counts: RepoCount[], repos: Map<string, RepoLite>, n = 6) {
  const w = new Map<string, { share: number; color: string | null }>();
  for (const { repo, commits } of counts) {
    const r = repos.get(repo);
    if (!r || r.isFork || commits <= 0) continue;
    const total = r.languages.reduce((a, l) => a + l.size, 0);
    if (!total) continue;
    for (const l of r.languages) {
      const cur = w.get(l.name) ?? { share: 0, color: l.color };
      cur.share += (commits * l.size) / total;
      w.set(l.name, cur);
    }
  }
  const sum = [...w.values()].reduce((a, x) => a + x.share, 0);
  if (!sum) return [];
  return [...w.entries()]
    .map(([name, x]) => ({ name, color: x.color, share: x.share / sum }))
    .sort((a, b) => b.share - a.share)
    .slice(0, n);
}

export function createdStats(repos: RepoLite[], owner: string, from: string, to: string) {
  const c = repos.filter((r) => r.owner === owner && r.createdAt >= from && r.createdAt <= to);
  return {
    total: c.length,
    public: c.filter((r) => !r.isPrivate).length,
    private: c.filter((r) => r.isPrivate).length,
    forks: c.filter((r) => r.isFork).length,
  };
}

export interface Star { repo: string; login: string; starredAt: string }

export function starStats(stars: Star[], self: string, from: string, to: string) {
  const s = stars.filter((x) => x.login !== self && x.starredAt >= from && x.starredAt <= to);
  return { stars: s.length, people: new Set(s.map((x) => x.login)).size };
}
