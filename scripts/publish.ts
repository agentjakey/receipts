// data/derived/stats.json + privacy rules -> data/public/snapshot.json.
// This is the only path from real data to the site. It validates against the
// schema, and the build runs the privacy scan over its output afterwards.
import { Redactor, type PublicRepo } from '../src/lib/privacy.ts';
import { snapshotSchema, type PublicRepoRef } from '../src/data/schema.ts';
import { fail, readJson, target, writeJson } from './lib/common.ts';
import { loadRules } from './lib/rules.ts';
import fs from 'node:fs';
import config from '../wrapped.config.ts';

const t = target();
// Test hooks: --as-user publishes the demo data as if it were a real user (so the
// clock-off rule applies), --disabled overrides config.disabledSlides, --out the path.
const argv = process.argv;
const asUser = argv.includes('--as-user');
const disabled = argv.includes('--disabled') ? argv[argv.indexOf('--disabled') + 1]!.split(',') : config.disabledSlides;
const outPath = argv.includes('--out') ? argv[argv.indexOf('--out') + 1]! : t.snapshot;
if (!fs.existsSync(t.derived)) fail(`Missing ${t.derived}. Run derive first.`);
const s = readJson(t.derived);
const rules = loadRules(t);
const red = new Redactor(rules.privacy);
const meta = s.repoMeta as Record<string, { isPrivate: boolean; language: string | null; color: string | null }>;
const counts = s.counts as { repo: string; commits: number }[];

// Assign identities in commit order so redaction numbers are stable and say nothing about names.
const ids = new Map<string, PublicRepo | null>();
for (const c of counts) ids.set(c.repo, red.ref({ nameWithOwner: c.repo, isPrivate: meta[c.repo]?.isPrivate ?? true }));

function ref(repo: string, commits: number): PublicRepoRef | null {
  const p = ids.get(repo) ?? red.ref({ nameWithOwner: repo, isPrivate: meta[repo]?.isPrivate ?? true });
  if (!p) return null;
  const m = meta[repo];
  return { ...p, commits, language: p.redacted ? null : (m?.language ?? null), color: p.redacted ? null : (m?.color ?? null) };
}
const shown = (r: PublicRepoRef | null): r is PublicRepoRef => r !== null;
const publicOnly = rules.privacy.mode === 'public-only';
const visible = counts.filter((c) => ids.get(c.repo));

const top = visible.slice(0, 5).map((c) => ref(c.repo, c.commits)).filter(shown);
const sprint = (s.sprint as any[]).filter((m) => m.total > 0).map((m) => ({
  month: m.month,
  total: m.total,
  top: (m.top as { repo: string; commits: number }[]).map((x) => { const r = ref(x.repo, x.commits); return r && { id: r.id, commits: x.commits }; }).filter((x): x is { id: string; commits: number } => x !== null),
}));
const sprintIds = new Set(sprint.flatMap((m) => m.top.map((x) => x.id)));
const sprintRepos = counts.map((c) => ref(c.repo, c.commits)).filter(shown).filter((r) => sprintIds.has(r.id));

const albums = (s.albums as any[]).map((a) => {
  const members = (a.members as { repo: string; commits: number }[]).map((m) => ({ m, r: ref(m.repo, m.commits) }));
  const kept = publicOnly ? members.filter((x) => x.r) : members;
  return {
    id: a.id,
    title: a.title,
    commits: kept.reduce((n, x) => n + x.m.commits, 0),
    repos: kept.length,
    tracks: members.map((x) => x.r).filter(shown).filter((r) => !r.redacted),
  };
}).filter((a) => a.repos > 0);

const fc = s.firstCommit;
// Coding clock off: the hours someone works and sleeps never reach the site, not even the bundle.
const hoursHidden = (!t.fixture || asUser) && disabled.includes('coding-clock');
const zeros = (n: number) => Array.from({ length: n }, () => 0);
const clock = hoursHidden
  ? { ...s.clock, grid: zeros(7).map(() => zeros(24)), hours: zeros(24), peakHour: null, after10Share: null, lateShare: null }
  : s.clock;
const snapshot = {
  version: 1 as const,
  snapshotAt: s.snapshotAt,
  window: s.window,
  user: s.user,
  privacyMode: rules.privacy.mode,
  contributions: (({ calendarTotalFromGitHub: _ignored, ...rest }) => rest)(s.contributions),
  calendar: s.calendar && {
    days: s.calendar.days, activeDays: s.calendar.activeDays, longestStreak: s.calendar.longestStreak,
    currentStreak: s.calendar.currentStreak, longestGap: s.calendar.longestGap, busiestDay: s.calendar.busiestDay,
    busiestWeek: s.calendar.busiestWeek, busiestMonth: s.calendar.busiestMonth, byMonth: s.calendar.byMonth,
    weekendShare: s.calendar.weekendShare,
  },
  hoursHidden,
  synthetic: t.fixture && !asUser,
  clock,
  lines: s.lines,
  firstCommit: fc && { at: hoursHidden ? fc.date : fc.at, date: fc.date, hour: hoursHidden ? 0 : fc.hour, minute: hoursHidden ? 0 : fc.minute, nextRepoMinutes: fc.nextRepoMinutes ?? null, repo: ref(fc.repo, 0) },
  languages: s.languages,
  repos: {
    top,
    privateWithCommits: publicOnly ? 0 : s.privateWithCommits,
    withCommits: publicOnly ? visible.length : counts.length,
    created: publicOnly ? { ...s.created, total: s.created.public, private: 0 } : s.created,
  },
  sprint,
  sprintRepos,
  albums,
  albumMonths: s.albumMonths,
  stars: s.stars,
  words: s.words,
  social: s.social,
  shelf: s.shelf ?? { totalRead: null, books: [] },
  sources: {
    contributions: 'GitHub contributionsCollection for the window: contributionCalendar sum (days bucketed in the configured timezone).',
    contributionTypes: 'GitHub contributionsCollection totals by type.',
    calendar: 'GitHub contributionCalendar, per-day counts inside the window.',
    repoCommits: "GitHub commitContributionsByRepository: GitHub's own per-repo commit counts, private repos included.",
    sprint: 'commitContributionsByRepository queried once per calendar month.',
    clock: 'Authored timestamps of commits still reachable on a branch, deduped by SHA, merges excluded, converted to the configured timezone. Coverage = sample / credited commits.',
    lines: 'Median additions + deletions per commit over the same sample as the clock.',
    languages: "Weighting: each repo's language bytes, weighted by GitHub's credited commit count for that repo (this includes commits no longer on any branch, so rewritten histories still count). Forks excluded.",
    created: 'Repos you own with createdAt inside the window.',
    stars: 'Stars on repos you own, starredAt inside the window, your own account excluded.',
    words: 'Commit headlines from public, nameable repos only.',
    albums: 'Commit counts per project group. Group membership is a manual mapping.',
    linkedin: 'Typed in by hand from LinkedIn analytics (snapshot date shown). Never scraped. Months are approximate.',
    substack: 'Public RSS feed (dates, titles, links, word counts). Read minutes are Substack labels typed in by hand.',
    subscribers: 'Substack dashboard, typed in by hand.',
    workGithub: 'Self-reported. Never fetched.',
    shelf: 'Titles and authors from your bookshelf list (a partial shelf). Work links and page counts from the Open Library search API (number_of_pages_median), cached at collect time. Stories and books without a count stay out of the page total.',
  },
};

const parsed = snapshotSchema.safeParse(snapshot);
// In CI only the paths of failing fields are shown, never their values.
if (!parsed.success) fail(process.env.CI
  ? `snapshot failed schema validation at: ${parsed.error.issues.slice(0, 10).map((i) => i.path.join('.')).join(', ')}`
  : `snapshot failed schema validation:\n${JSON.stringify(parsed.error.issues.slice(0, 10), null, 1)}`);
writeJson(outPath, parsed.data);
console.log(`published -> ${outPath} (${top.length} top repos, ${albums.length} albums, mode ${rules.privacy.mode})`);
