// Generates a synthetic raw cache for the demo user (no network, no auth).
// Deterministic: same year in, same files out. It plants private names
// (zephyr-vault-secret, client-orchard-portal, acme-internal) that must never
// reach dist/; the privacy tests and CI rely on them.
import fs from 'node:fs';
import path from 'node:path';
import config from '../wrapped.config.ts';
import { addDays, toZoned, yearStartIso, zonedMidnightIso } from '../src/lib/stats/time.ts';
import { repoFile, writeJson } from './lib/common.ts';

const Y = config.year;
const TZ = config.timezone;
const RAW = config.fixture.raw;
const LOGIN = config.fixture.login;
const SNAP = `${Y}-12-02T20:00:00.000Z`;

// Tiny seeded PRNG (mulberry32).
let seed = 20260101;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
const hex = (n: number) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');

interface FRepo { owner: string; name: string; priv: boolean; fork?: boolean; lang: [string, string]; months: number[]; weight: number; created: string; readme: string; stars?: string[] }
const repos: FRepo[] = [
  { owner: LOGIN, name: 'pixel-garden', priv: false, lang: ['TypeScript', '#3178c6'], months: [3, 4, 5, 6, 7], weight: 5, created: `${Y}-03-02`, readme: '# Pixel Garden\nA tiny generative garden.', stars: ['friend-one', 'friend-two', LOGIN] },
  { owner: LOGIN, name: 'tide-tables', priv: false, lang: ['Python', '#3572A5'], months: [1, 2, 9, 10, 11], weight: 4, created: `${Y}-01-10`, readme: '# Tide Tables\nPredicts tides for fun.', stars: ['friend-one'] },
  { owner: LOGIN, name: 'lamp-post', priv: false, lang: ['Rust', '#dea584'], months: [8, 11], weight: 2, created: `${Y}-08-01`, readme: '# Lamp Post\nA status light.' },
  { owner: LOGIN, name: 'awesome-list', priv: false, fork: true, lang: ['Markdown', '#083fa1'], months: [], weight: 0, created: `${Y}-02-01`, readme: '# Awesome' },
  { owner: LOGIN, name: 'zephyr-vault-secret', priv: true, lang: ['Python', '#3572A5'], months: [5, 6, 11], weight: 6, created: `${Y}-05-04`, readme: '# Zephyr Vault Secret Lab\nPlanted private research repo.' },
  { owner: LOGIN, name: 'client-orchard-portal', priv: true, lang: ['TypeScript', '#3178c6'], months: [4, 5, 6, 7, 8], weight: 7, created: `${Y}-04-12`, readme: '# Orchard Portal for Planted Client Co\nInternal client build.' },
  { owner: 'acme-internal', name: 'ledger-quiet-tool', priv: true, lang: ['Go', '#00ADD8'], months: [9, 10], weight: 3, created: `${Y}-09-01`, readme: '# Quiet Ledger Tool\nOrg-internal.' },
  { owner: 'pal-account', name: 'shared-sketch', priv: false, lang: ['JavaScript', '#f1e05a'], months: [5], weight: 1, created: `${Y}-05-20`, readme: '# Shared Sketch\nA friend owns this one.' },
];
const nwo = (r: FRepo) => `${r.owner}/${r.name}`;

const from = yearStartIso(Y, TZ);
const lastDate = toZoned(SNAP, TZ).date;
const HEADLINES = ['fix typo in readme', 'add tide model', 'tune palette', 'refactor loader', 'write tests for parser', 'update docs', 'fix flaky test', 'add export button', 'clean up styles', 'ship v1'];
const SECRET_HEADLINES = ['zephyr: planted secret experiment config for vault', 'orchard: wire Planted Client Co invoice screen'];

// ---- commits, day by day
const commits = new Map<string, any[]>(repos.map((r) => [nwo(r), []]));
const perDay = new Map<string, number>();
for (let d = `${Y}-01-01`; d <= lastDate; d = addDays(d, 1)) {
  const m = Number(d.slice(5, 7));
  const active = repos.filter((r) => r.months.includes(m) && !r.fork);
  if (!active.length || rnd() < 0.45) continue;
  const n = 1 + Math.floor(rnd() * 6);
  for (let i = 0; i < n; i++) {
    const total = active.reduce((a, r) => a + r.weight, 0);
    let x = rnd() * total; let r = active[0]!;
    for (const a of active) { x -= a.weight; if (x <= 0) { r = a; break; } }
    const hour = pick([9, 10, 10, 11, 14, 15, 16, 20, 22, 23, 0, 1]);
    // Local wall-clock time -> UTC via the zone's midnight for that date.
    const [yy, mm, dd] = d.split('-').map(Number) as [number, number, number];
    const at = new Date(Date.parse(zonedMidnightIso(yy, mm, dd, TZ)) + (hour * 60 + Math.floor(rnd() * 60)) * 60_000).toISOString();
    const secret = r.priv && rnd() < 0.1;
    commits.get(nwo(r))!.push({
      oid: hex(40), authoredDate: at, committedDate: at,
      additions: Math.floor(rnd() * 300), deletions: Math.floor(rnd() * 80), changedFilesIfAvailable: 1 + Math.floor(rnd() * 5),
      messageHeadline: secret ? pick(SECRET_HEADLINES) : pick(HEADLINES),
      parents: { totalCount: 1 }, author: { user: { login: LOGIN } }, committer: { user: { login: LOGIN } },
    });
    const z = toZoned(at, TZ).date;
    perDay.set(z, (perDay.get(z) ?? 0) + 1);
  }
}
// A few extra contribution-only days (PRs/issues) so calendar > commits.
for (const d of [`${Y}-02-14`, `${Y}-06-30`, `${Y}-10-31`]) perDay.set(d, (perDay.get(d) ?? 0) + 1);

const countBy = (pred: (c: any) => boolean) => repos
  .map((r) => ({ repository: { nameWithOwner: nwo(r), isPrivate: r.priv }, contributions: { totalCount: commits.get(nwo(r))!.filter(pred).length } }))
  .filter((x) => x.contributions.totalCount > 0)
  .sort((a, b) => b.contributions.totalCount - a.contributions.totalCount);

// Calendar weeks start on the Sunday before Jan 1, like GitHub's (includes prior-year days).
const weeks: any[] = [];
let wk: any[] = [];
const firstSunday = addDays(`${Y}-01-01`, -new Date(`${Y}-01-01T12:00:00Z`).getUTCDay());
for (let d = firstSunday; d <= lastDate; d = addDays(d, 1)) {
  wk.push({ date: d, contributionCount: d < `${Y}-01-01` ? 2 : (perDay.get(d) ?? 0), weekday: new Date(`${d}T12:00:00Z`).getUTCDay() });
  if (wk.length === 7) { weeks.push({ contributionDays: wk }); wk = []; }
}
if (wk.length) weeks.push({ contributionDays: wk });
const inYear = weeks.flatMap((w) => w.contributionDays).filter((d: any) => d.date >= `${Y}-01-01`);
const calTotal = inYear.reduce((a: number, d: any) => a + d.contributionCount, 0);
const allCommits = [...commits.values()].flat();

function collection(pred: (c: any) => boolean, cal: any[], total: number) {
  const n = allCommits.filter(pred).length;
  return {
    user: {
      id: 'U_fixture',
      contributionsCollection: {
        totalCommitContributions: n, totalIssueContributions: 1, totalPullRequestContributions: 2, totalPullRequestReviewContributions: 0,
        totalRepositoryContributions: repos.filter((r) => r.owner === LOGIN).length, restrictedContributionsCount: 0,
        totalRepositoriesWithContributedCommits: countBy(pred).length,
        contributionCalendar: { totalContributions: total, weeks: cal },
        commitContributionsByRepository: countBy(pred),
        pullRequestContributionsByRepository: [], issueContributionsByRepository: [], pullRequestReviewContributionsByRepository: [],
        repositoryContributions: { totalCount: 0, nodes: [] },
      },
    },
  };
}

fs.rmSync(RAW, { recursive: true, force: true });
writeJson(path.join(RAW, 'meta.json'), { snapshotAt: SNAP, from, to: SNAP, year: Y, timezone: TZ });
writeJson(path.join(RAW, 'user.json'), { login: LOGIN, id: 1 });
writeJson(path.join(RAW, 'contributions.json'), collection(() => true, weeks, calTotal));
for (let m = 1; m <= 12; m++) {
  const mm = String(m).padStart(2, '0');
  if (`${Y}-${mm}-01` > lastDate) break;
  writeJson(path.join(RAW, 'contrib-month', `${mm}.json`), collection((c) => toZoned(c.authoredDate, TZ).month === m, [], 0));
}
writeJson(path.join(RAW, 'repos-all.json'), repos.map((r) => ({
  nameWithOwner: nwo(r), name: r.name, owner: { login: r.owner, __typename: r.owner === LOGIN ? 'User' : 'Organization' },
  isPrivate: r.priv, visibility: r.priv ? 'PRIVATE' : 'PUBLIC', isFork: !!r.fork, isArchived: false, isTemplate: false,
  createdAt: `${r.created}T18:00:00Z`, pushedAt: SNAP, updatedAt: SNAP, description: null, homepageUrl: null,
  stargazerCount: (r.stars ?? []).length, forkCount: 0, diskUsage: 100, parent: null, templateRepository: null,
  repositoryTopics: { nodes: [] }, primaryLanguage: { name: r.lang[0], color: r.lang[1] },
  languages: { totalSize: 1000, edges: [{ size: 900, node: { name: r.lang[0], color: r.lang[1] } }, { size: 100, node: { name: 'CSS', color: '#563d7c' } }] },
  defaultBranchRef: { name: 'main' }, refs: { totalCount: 1 },
})));
for (const r of repos) {
  writeJson(path.join(RAW, 'commits', `${repoFile(nwo(r))}.json`), { totalCount: commits.get(nwo(r))!.length, nodes: commits.get(nwo(r)) });
  writeJson(path.join(RAW, 'readme', `${repoFile(nwo(r))}.json`), { text: r.readme });
  if (r.stars?.length) writeJson(path.join(RAW, 'stars', `${repoFile(nwo(r))}.json`), { totalCount: r.stars.length, nodes: r.stars.map((login, i) => ({ login, starredAt: `${Y}-0${i + 4}-15T12:00:00Z` })) });
}
const posts = [['05-06', 'Hello, Readers', 600], ['05-13', 'Week Two Notes', 900], ['05-20', 'On Tides', 1400], ['07-01', 'Midsummer Essay', 2100]] as const;
fs.mkdirSync(path.join(RAW, 'substack'), { recursive: true });
fs.writeFileSync(path.join(RAW, 'substack', 'feed.xml'), `<?xml version="1.0"?><rss><channel><title>Demo Notes</title>${posts.map(([d, t, w]) =>
  `<item><title><![CDATA[${t}]]></title><link>https://example.com/p/${t.toLowerCase().replace(/[^a-z]+/g, '-')}</link><pubDate>${new Date(`${Y}-${d}T16:00:00Z`).toUTCString()}</pubDate><content:encoded><![CDATA[<p>${'word '.repeat(w)}</p>]]></content:encoded></item>`).join('')}</channel></rss>\n`);
console.log(`fixture -> ${RAW} (${allCommits.length} commits, ${calTotal} contributions)`);
