// raw cache -> data/derived/stats.json. The output still contains real repo
// names (private ones included), so data/derived/ is gitignored.
// `publish` is the only step that turns it into something shippable.
import fs from 'node:fs';
import path from 'node:path';
import config from '../wrapped.config.ts';
import { calendarStats, type Day } from '../src/lib/stats/calendar.ts';
import { cleanCommits, clockStats, firstCommit, lineStats, minutesToNextRepo, wordStats, type Commit } from '../src/lib/stats/commits.ts';
import { createdStats, languageShare, starStats, topRepos, type RepoCount, type RepoLite, type Star } from '../src/lib/stats/repos.ts';
import { deriveBooks } from './lib/books.ts';
import { linkedinStats, substackStats, type LinkedInPost, type SubstackPost } from '../src/lib/stats/social.ts';
import { canName } from '../src/lib/privacy.ts';
import { toZoned } from '../src/lib/stats/time.ts';
import { fail, listJson, readJson, readYamlIf, repoFromFile, target, writeJson } from './lib/common.ts';
import { loadRules } from './lib/rules.ts';

const t = target();
const R = (p: string) => path.join(t.raw, p);
if (!fs.existsSync(R('meta.json'))) fail(`No raw data in ${t.raw}. Run \`npm run collect\` first (or use --fixture).`);
const rules = loadRules(t);
const meta = readJson(R('meta.json'));
const tz: string = meta.timezone ?? config.timezone;
const cc = readJson(R('contributions.json')).user.contributionsCollection;

// ---- calendar (GitHub buckets days in the user's zone; verified against commit times)
const yearPrefix = `${meta.year}-`;
const days: Day[] = cc.contributionCalendar.weeks.flatMap((w: any) => w.contributionDays)
  .map((d: any) => ({ date: d.date, count: d.contributionCount }))
  .filter((d: Day) => d.date.startsWith(yearPrefix) && d.date <= toZoned(meta.to, tz).date);
const calendar = calendarStats(days);

// ---- repos
const reposRaw: any[] = readJson(R('repos-all.json'));
const repos = new Map<string, RepoLite>(reposRaw.map((r) => [r.nameWithOwner, {
  nameWithOwner: r.nameWithOwner, owner: r.owner.login, isPrivate: r.isPrivate, isFork: r.isFork, createdAt: r.createdAt,
  language: r.primaryLanguage?.name ?? null, languageColor: r.primaryLanguage?.color ?? null,
  languages: (r.languages?.edges ?? []).map((e: any) => ({ name: e.node.name, color: e.node.color ?? null, size: e.size })),
  stars: r.stargazerCount ?? 0,
}]));
const isPrivate = (n: string) => repos.get(n)?.isPrivate ?? true; // unknown repos are treated as private
const counts: RepoCount[] = cc.commitContributionsByRepository.map((x: any) => ({ repo: x.repository.nameWithOwner, commits: x.contributions.totalCount }));

// ---- commits still in history
const allCommits: Commit[] = [];
for (const dir of ['commits', 'commits-branches']) {
  for (const f of listJson(R(dir))) {
    const repo = repoFromFile(f);
    for (const c of readJson(R(`${dir}/${f}`)).nodes ?? []) {
      allCommits.push({ oid: c.oid, repo, authoredDate: c.authoredDate, additions: c.additions ?? 0, deletions: c.deletions ?? 0, parents: c.parents?.totalCount ?? 1, headline: c.messageHeadline ?? '' });
    }
  }
}
const counted = new Set(counts.map((c) => c.repo));
const clean = cleanCommits(allCommits, counted, meta.from, meta.to);
const clock = clockStats(clean, tz);
const coverage = cc.totalCommitContributions ? clean.length / cc.totalCommitContributions : null;
const first = firstCommit(clean);
const nameable = (n: string) => canName({ nameWithOwner: n, isPrivate: isPrivate(n) }, rules.privacy) === 'name';
const words = wordStats(clean.filter((c) => nameable(c.repo)).map((c) => c.headline));

// ---- months (GitHub's own per-repo counts per calendar month)
const sprint: { month: number; total: number; top: RepoCount[]; all: RepoCount[] }[] = [];
for (const f of listJson(R('contrib-month'))) {
  const m = Number(f.slice(0, 2));
  const mc = readJson(R(`contrib-month/${f}`)).user.contributionsCollection;
  const all: RepoCount[] = mc.commitContributionsByRepository.map((x: any) => ({ repo: x.repository.nameWithOwner, commits: x.contributions.totalCount }));
  sprint.push({ month: m, total: mc.totalCommitContributions, top: topRepos(all, 5), all });
}
sprint.sort((a, b) => a.month - b.month);

// ---- albums
const albumOf = new Map<string, string>();
for (const a of rules.albums) for (const r of a.repos) albumOf.set(r, a.id);
for (const [id, members] of Object.entries(rules.albumMembers)) for (const r of members) albumOf.set(r, id);
const albums = rules.albums.map((a) => {
  const members = counts.filter((c) => albumOf.get(c.repo) === a.id);
  return { id: a.id, title: a.title, commits: members.reduce((s, c) => s + c.commits, 0), repos: members.length, members: members.sort((x, y) => y.commits - x.commits) };
});
const unassigned = counts.filter((c) => !albumOf.has(c.repo));
const albumMonths = sprint.map((s) => {
  const shares: Record<string, number> = {};
  for (const c of s.all) { const a = albumOf.get(c.repo) ?? 'other'; shares[a] = (shares[a] ?? 0) + c.commits; }
  for (const k of Object.keys(shares)) shares[k] = s.total ? shares[k]! / s.total : 0;
  return { month: s.month, shares };
});

// ---- stars
const stars: Star[] = [];
for (const f of listJson(R('stars'))) for (const s of readJson(R(`stars/${f}`)).nodes ?? []) stars.push({ repo: repoFromFile(f), login: s.login, starredAt: s.starredAt });

// ---- social
const social = readYamlIf<any>(path.join(t.content, 'social.yaml'));
let linkedin = null;
if (social?.linkedin?.posts) {
  const posts: LinkedInPost[] = social.linkedin.posts.map((p: any) => ({ ...p, inWindow: p.in_window !== false }));
  const ls = linkedinStats(posts, String(social.linkedin.snapshot));
  const told = new Set(posts.filter((p) => p.inWindow && p.repo && nameable(p.repo)).map((p) => p.repo));
  linkedin = { snapshot: String(social.linkedin.snapshot), ...ls, topBuild: ls.topBuild && { id: ls.topBuild.id, label: ls.topBuild.label, impressions: ls.topBuild.impressions }, shippedAndTold: told.size };
}
let substack = null;
const feedPath = R('substack/feed.xml');
if (social?.substack && fs.existsSync(feedPath)) {
  const xml = fs.readFileSync(feedPath, 'utf8');
  const tag = (block: string, name: string) => {
    const m = block.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`));
    return m ? m[1]! : '';
  };
  const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const minutes: Record<string, number> = social.substack.minutes ?? {};
  const items: SubstackPost[] = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const block = m[1]!;
    const title = decode(tag(block, 'title')).trim();
    const text = tag(block, 'content:encoded').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
    return {
      date: toZoned(new Date(tag(block, 'pubDate')).toISOString(), tz).date,
      title,
      link: tag(block, 'link').trim(),
      words: (text.match(/\S+/g) ?? []).length,
      minutes: minutes[title] ?? null,
    };
  }).filter((p) => p.date.startsWith(yearPrefix));
  substack = { name: social.substack.name, url: social.substack.url, subscribers: social.substack.subscribers ?? null, ...substackStats(items), items: items.sort((a, b) => a.date.localeCompare(b.date)) };
}

const stats = {
  snapshotAt: meta.snapshotAt,
  window: { from: meta.from, to: meta.to, timezone: tz, year: meta.year },
  user: { login: t.login, displayName: t.displayName },
  contributions: {
    total: calendar.total,
    perDay: calendar.perDay,
    commits: cc.totalCommitContributions,
    pullRequests: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    reviews: cc.totalPullRequestReviewContributions,
    reposCreated: cc.totalRepositoryContributions,
    restricted: cc.restrictedContributionsCount,
    reposContributedTo: counts.length,
    calendarTotalFromGitHub: cc.contributionCalendar.totalContributions,
  },
  calendar: { ...calendar, days: days.map((d) => [d.date, d.count]) },
  clock: { ...clock, coverage },
  lines: lineStats(clean),
  firstCommit: first && { at: first.authoredDate, repo: first.repo, nextRepoMinutes: minutesToNextRepo(clean, first), ...(({ date, hour, minute }) => ({ date, hour, minute }))(toZoned(first.authoredDate, tz)) },
  languages: languageShare(counts, repos),
  counts: counts.sort((a, b) => b.commits - a.commits),
  repoMeta: Object.fromEntries(counts.map((c) => [c.repo, { isPrivate: isPrivate(c.repo), language: repos.get(c.repo)?.language ?? null, color: repos.get(c.repo)?.languageColor ?? null }])),
  privateWithCommits: counts.filter((c) => isPrivate(c.repo)).length,
  created: createdStats([...repos.values()], t.login, meta.from, meta.to),
  sprint: sprint.map(({ month, total, top }) => ({ month, total, top })),
  albums,
  albumMonths,
  unassigned: unassigned.map((c) => c.repo),
  stars: starStats(stars, t.login, meta.from, meta.to),
  words,
  social: { linkedin, substack },
  shelf: deriveBooks(t.raw, t.content),
  checks: {
    walkedUnique: clean.length,
    sumOfRepoCounts: counts.reduce((a, c) => a + c.commits, 0),
  },
};
writeJson(t.derived, stats);
console.log(`derived -> ${t.derived}`);
console.log(`  contributions ${stats.contributions.total}, commits ${stats.contributions.commits}, clock sample ${clock.sample} (${coverage === null ? 'n/a' : (100 * coverage).toFixed(1) + '%'})`);
if (unassigned.length) console.log(`  ${unassigned.length} repos with commits are in no album (counted under "other")`);
