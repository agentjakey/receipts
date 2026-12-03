// Public-only mode, made true even when you are logged in as yourself.
//
// GitHub answers contributionsCollection for your own login with your private
// contributions included: private repo names in the per-repo lists, private commits in
// the totals, private days in the calendar. Public-only mode must not keep any of that.
// So before anything is written to disk, collect drops every private repo entry, sums the
// totals again from public repos, and rebuilds the calendar from the per-day
// contributions to public repos. Checked against GitHub: with nothing dropped, the
// rebuilt calendar matches GitHub's own day for day when days are keyed in the
// window's timezone.

const KINDS = [
  ['commitContributionsByRepository', 'totalCommitContributions'],
  ['pullRequestContributionsByRepository', 'totalPullRequestContributions'],
  ['issueContributionsByRepository', 'totalIssueContributions'],
  ['pullRequestReviewContributionsByRepository', 'totalPullRequestReviewContributions'],
] as const;

/** dropped: entries removed; privateRepos: the private repos they came from (kept in memory only). */
export interface PublicViewResult { dropped: number; truncated: number; privateRepos: Set<string> }

const dayKey = (iso: string, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

/** Strips private contributions from one contributionsCollection, in place. With
 *  `withDays` (the query asked for per-day nodes) the calendar is rebuilt from them;
 *  without, the caller rebuilds it (see rebuildCalendar). */
export function toPublicView(cc: any, tz: string, withDays: boolean): PublicViewResult {
  let dropped = 0, truncated = 0;
  const privateRepos = new Set<string>();
  const perDay = new Map<string, number>();
  const add = (iso: string, n: number) => { const k = dayKey(iso, tz); perDay.set(k, (perDay.get(k) ?? 0) + n); };
  for (const [list, total] of KINDS) {
    const before = cc[list].length;
    for (const x of cc[list]) if (x.repository.isPrivate) privateRepos.add(x.repository.nameWithOwner);
    cc[list] = cc[list].filter((x: any) => !x.repository.isPrivate);
    dropped += before - cc[list].length;
    cc[total] = cc[list].reduce((s: number, x: any) => s + x.contributions.totalCount, 0);
    if (withDays) for (const x of cc[list]) {
      const nodes = x.contributions.nodes ?? [];
      const sum = nodes.reduce((s: number, n: any) => s + (n.commitCount ?? 1), 0);
      if (sum < x.contributions.totalCount) truncated++;
      for (const n of nodes) add(n.occurredAt, n.commitCount ?? 1);
    }
  }
  const rc = cc.repositoryContributions;
  for (const n of rc.nodes) if (n.repository.isPrivate) privateRepos.add(n.repository.nameWithOwner);
  const keep = rc.nodes.filter((n: any) => !n.repository.isPrivate);
  dropped += rc.nodes.length - keep.length;
  rc.nodes = keep;
  rc.totalCount = keep.length;
  cc.totalRepositoryContributions = keep.length;
  if (withDays) for (const n of keep) add(n.occurredAt, 1);
  cc.totalRepositoriesWithContributedCommits = cc.commitContributionsByRepository.length;
  cc.restrictedContributionsCount = 0;
  cc.hasAnyRestrictedContributions = false;
  if (withDays) rebuildCalendar(cc, perDay);
  return { dropped, truncated, privateRepos };
}

/** Sets every calendar day's count from `perDay` (date -> count). Returns how many
 *  counted contributions fell on no calendar day (should be 0). */
export function rebuildCalendar(cc: any, perDay: Map<string, number>): number {
  const seen = new Set<string>();
  let total = 0;
  for (const w of cc.contributionCalendar.weeks) for (const d of w.contributionDays) {
    d.contributionCount = perDay.get(d.date) ?? 0;
    seen.add(d.date);
    total += d.contributionCount;
  }
  cc.contributionCalendar.totalContributions = total;
  return [...perDay].filter(([k]) => !seen.has(k)).reduce((s, [, n]) => s + n, 0);
}

/** date -> count from an already rebuilt calendar. */
export const calendarDays = (cc: any): Map<string, number> =>
  new Map(cc.contributionCalendar.weeks.flatMap((w: any) => w.contributionDays).map((d: any) => [d.date, d.contributionCount]));
