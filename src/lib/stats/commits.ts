import { median, toZoned } from './time.ts';

export interface Commit {
  oid: string;
  repo: string;
  authoredDate: string;
  additions: number;
  deletions: number;
  parents: number;
  headline: string;
}

/** Unique by oid, non-merge, restricted to the given repos. Forks share history, so dedupe matters. */
export function cleanCommits(all: Commit[], countedRepos: Set<string>, from: string, to: string): Commit[] {
  const seen = new Map<string, Commit>();
  for (const c of all) {
    if (!countedRepos.has(c.repo) || c.parents > 1) continue;
    if (c.authoredDate < from || c.authoredDate > to) continue;
    if (!seen.has(c.oid)) seen.set(c.oid, c);
  }
  return [...seen.values()];
}

export interface ClockStats {
  grid: number[][]; // [weekday 0=Sun][hour]
  hours: number[];
  weekdays: number[];
  peakHour: number | null;
  peakWeekday: number | null;
  /** 22:00 to 23:59 */
  after10Share: number | null;
  /** 22:00 to 03:59 */
  lateShare: number | null;
  sample: number;
}

export function clockStats(commits: Commit[], timeZone: string): ClockStats {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  let after10 = 0, late = 0;
  for (const c of commits) {
    const z = toZoned(c.authoredDate, timeZone);
    grid[z.weekday]![z.hour]!++;
    if (z.hour >= 22) after10++;
    if (z.hour >= 22 || z.hour < 4) late++;
  }
  const hours = Array.from({ length: 24 }, (_, h) => grid.reduce((a, row) => a + row[h]!, 0));
  const weekdays = grid.map((row) => row.reduce((a, b) => a + b, 0));
  const argmax = (xs: number[]) => (xs.some((x) => x > 0) ? xs.indexOf(Math.max(...xs)) : null);
  const n = commits.length;
  return {
    grid, hours, weekdays,
    peakHour: argmax(hours),
    peakWeekday: argmax(weekdays),
    after10Share: n ? after10 / n : null,
    lateShare: n ? late / n : null,
    sample: n,
  };
}

export function lineStats(commits: Commit[]) {
  return {
    medianLinesChanged: median(commits.map((c) => c.additions + c.deletions)),
    sample: commits.length,
  };
}

export function firstCommit(commits: Commit[]): Commit | null {
  let first: Commit | null = null;
  for (const c of commits) if (!first || c.authoredDate < first.authoredDate) first = c;
  return first;
}

/** Minutes from the first commit to the first commit in a different repo (the "then, N minutes later" beat). */
export function minutesToNextRepo(commits: Commit[], first: Commit | null): number | null {
  if (!first) return null;
  let next: Commit | null = null;
  for (const c of commits) if (c.repo !== first.repo && c.authoredDate >= first.authoredDate && (!next || c.authoredDate < next.authoredDate)) next = c;
  return next ? Math.floor((Date.parse(next.authoredDate) - Date.parse(first.authoredDate)) / 60000) : null;
}

const STOP = new Set(['the', 'a', 'an', 'and', 'to', 'of', 'in', 'for', 'on', 'with', 'from', 'at', 'by', 'is', 'it', 'as', 'be', 'this', 'that', 'into', 'via', 'or', 'md', 'py', 'ts', 'js']);

/** Word counts from commit headlines. Callers must pass public, allowlisted commits only. */
export function wordStats(headlines: string[], top = 12) {
  const counts = new Map<string, number>();
  let fixes = 0;
  for (const h of headlines) {
    if (/\bfix/i.test(h)) fixes++;
    for (const w of h.toLowerCase().match(/[a-z][a-z-]{1,}/g) ?? []) if (!STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return {
    top: [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top),
    fixShare: headlines.length ? fixes / headlines.length : null,
    sample: headlines.length,
  };
}
