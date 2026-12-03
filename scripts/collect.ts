// Read-only collector. Every GitHub call goes through the `gh` CLI, so the token
// never enters this process, its files or its logs. GET and GraphQL queries only.
// Responses are cached in data/raw/ (gitignored); reruns skip cached files.
// Delete data/raw/ (or one file in it) to refetch.
//
// Two modes, picked from who the token belongs to:
//   owner   the token is yours (gh auth login): private repos count toward totals and stay
//           redacted on screen unless allowlisted (privacy.yaml).
//   public  the token is someone else's or a GitHub Actions token, or privacyMode is
//           public-only: only public repos and public contributions are kept. GitHub
//           still includes your private contributions when the token is yours, so they
//           are dropped before anything is written (scripts/lib/public-view.ts).
// In CI (CI=true) logs carry counts only: no repo names, commit messages or API errors,
// because Actions logs on public repos are public.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import config from '../wrapped.config.ts';
import { yearStartIso, zonedMidnightIso } from '../src/lib/stats/time.ts';
import { collectBooks } from './lib/books.ts';
import { fail, readYamlIf, repoFile } from './lib/common.ts';
import { calendarDays, rebuildCalendar, toPublicView } from './lib/public-view.ts';

const RAW = path.resolve(config.paths.raw);
const CI = !!process.env.CI;
/** In CI, never echo anything that came back from the API. */
const say = (local: string, ci?: string) => { if (!CI) console.log(local); else if (ci) console.log(ci); };

function sleep(ms: number) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

function gh(args: string[], allowFail = false): string | null {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e: any) {
      const msg = `${e.stderr ?? ''}${e.stdout ?? ''}`;
      if (/rate limit|secondary|502|503|timed? ?out/i.test(msg) && attempt < 3) { sleep(5000 * (attempt + 1)); continue; }
      if (allowFail) return null;
      fail(CI ? `gh ${args[0]} failed: ${errorKind(msg)} (details hidden in CI; run collect locally to see them)` : `gh ${args.slice(0, 2).join(' ')} failed: ${msg.slice(0, 300)}`);
    }
  }
  return null;
}

/** A failure category that names nothing: safe for a public log. */
function errorKind(msg: string): string {
  if (/rate limit|secondary/i.test(msg)) return 'API rate limit reached. The workflow token allows about 1,000 requests an hour; wait an hour, or add a WRAPPED_TOKEN secret (5,000 an hour)';
  if (/not accessible by integration|FORBIDDEN/i.test(msg)) return "forbidden, this token isn't allowed to read something collect asked for";
  const status = /HTTP (\d{3})/.exec(msg)?.[1];
  if (status === '401') return 'HTTP 401, the token was rejected';
  if (status) return `HTTP ${status}`;
  if (/timed? ?out|ETIMEDOUT|ECONNRESET/i.test(msg)) return 'network timeout';
  return 'unknown error';
}

function gql(query: string, vars: Record<string, string | number | null> = {}, allowFail = false): any {
  const args = ['api', 'graphql', '-f', `query=${query.replace(/\s+/g, ' ')}`];
  for (const [k, v] of Object.entries(vars)) {
    if (v === null || v === undefined) continue;
    args.push(typeof v === 'string' ? '-f' : '-F', `${k}=${v}`);
  }
  const out = gh(args, allowFail);
  if (out === null) return null;
  const json = JSON.parse(out);
  if (json.errors && !json.data) { if (allowFail) return null; fail(CI ? 'GraphQL query failed (details hidden in CI)' : JSON.stringify(json.errors).slice(0, 300)); }
  return json.data;
}

function cached<T>(rel: string, fn: () => T): T {
  const p = path.join(RAW, rel);
  if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  const v = fn();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 1));
  return v;
}

function paginate(query: string, vars: Record<string, string | number | null>, pick: (d: any) => any) {
  const nodes: any[] = []; let cursor: string | null = null; let totalCount: number | null = null;
  do {
    const conn = pick(gql(query, { ...vars, cursor }));
    if (!conn) break;
    totalCount = conn.totalCount ?? null;
    nodes.push(...conn.nodes);
    cursor = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
  } while (cursor);
  return { totalCount, nodes };
}

// ---------- queries ----------
// Per-day nodes (public mode, monthly queries): a month has at most 31 commit days, so
// first:100 holds them all; other kinds are one node per item.
const BY_REPO_PLAIN = 'repository { nameWithOwner isPrivate } contributions { totalCount }';
const BY_REPO_DAYS = (commits: boolean) => `repository { nameWithOwner isPrivate } contributions(first:100) { totalCount nodes { occurredAt${commits ? ' commitCount' : ''} } }`;
const contribQuery = (days: boolean) => {
  const by = (commits: boolean) => (days ? BY_REPO_DAYS(commits) : BY_REPO_PLAIN);
  return Q_CONTRIB_T.replace('COMMITS_BY', by(true)).replace(/OTHER_BY/g, by(false));
};
const Q_CONTRIB_T = `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){ id
 contributionsCollection(from:$from,to:$to){ startedAt endedAt
  totalCommitContributions totalIssueContributions totalPullRequestContributions
  totalPullRequestReviewContributions totalRepositoryContributions
  restrictedContributionsCount hasAnyRestrictedContributions
  totalRepositoriesWithContributedCommits
  contributionCalendar { totalContributions weeks { contributionDays { date contributionCount weekday } } }
  commitContributionsByRepository(maxRepositories:100){ COMMITS_BY }
  pullRequestContributionsByRepository(maxRepositories:100){ OTHER_BY }
  issueContributionsByRepository(maxRepositories:100){ OTHER_BY }
  pullRequestReviewContributionsByRepository(maxRepositories:100){ OTHER_BY }
  repositoryContributions(first:100){ totalCount nodes { occurredAt repository { nameWithOwner isPrivate createdAt } } }
 } } }`;

const REPO_FIELDS = `nameWithOwner name owner { login __typename } isPrivate visibility isFork isArchived isTemplate
 createdAt pushedAt updatedAt description homepageUrl stargazerCount forkCount diskUsage
 parent { nameWithOwner } templateRepository { nameWithOwner }
 repositoryTopics(first:20){ nodes { topic { name } } }
 primaryLanguage { name color }
 languages(first:25, orderBy:{field:SIZE, direction:DESC}){ totalSize edges { size node { name color } } }
 defaultBranchRef { name }
 refs(refPrefix:"refs/heads/", first:0){ totalCount }`;

const Q_VIEWER_REPOS = `query($cursor:String){ viewer { repositories(first:50, after:$cursor,
 affiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER], ownerAffiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER]){
 totalCount pageInfo { hasNextPage endCursor } nodes { ${REPO_FIELDS} } } } }`;
const Q_CONTRIBUTED = `query($cursor:String){ viewer { repositoriesContributedTo(first:50, after:$cursor, includeUserRepositories:true,
 contributionTypes:[COMMIT,PULL_REQUEST,ISSUE,PULL_REQUEST_REVIEW,REPOSITORY]){
 totalCount pageInfo { hasNextPage endCursor } nodes { ${REPO_FIELDS} } } } }`;
// Public mode: the same lists, read through user(login:) with privacy:PUBLIC.
const Q_USER_REPOS = `query($login:String!,$cursor:String){ user(login:$login){ repositories(first:50, after:$cursor, privacy:PUBLIC,
 ownerAffiliations:[OWNER]){ totalCount pageInfo { hasNextPage endCursor } nodes { ${REPO_FIELDS} } } } }`;
const Q_USER_CONTRIBUTED = `query($login:String!,$cursor:String){ user(login:$login){ repositoriesContributedTo(first:50, after:$cursor, privacy:PUBLIC,
 includeUserRepositories:true, contributionTypes:[COMMIT,PULL_REQUEST,ISSUE,PULL_REQUEST_REVIEW,REPOSITORY]){
 totalCount pageInfo { hasNextPage endCursor } nodes { ${REPO_FIELDS} } } } }`;
const Q_ORG_REPOS = `query($org:String!,$cursor:String){ organization(login:$org){ login
 repositories(first:50, after:$cursor){ totalCount pageInfo { hasNextPage endCursor } nodes { ${REPO_FIELDS} } } } }`;
const COMMIT_FIELDS = 'oid authoredDate committedDate additions deletions changedFilesIfAvailable messageHeadline parents { totalCount } author { user { login } } committer { user { login } }';
const Q_HISTORY = `query($owner:String!,$name:String!,$author:ID!,$since:GitTimestamp!,$until:GitTimestamp!,$cursor:String){
 repository(owner:$owner,name:$name){ defaultBranchRef { name target { ... on Commit {
  history(first:50, after:$cursor, author:{id:$author}, since:$since, until:$until){
   totalCount pageInfo { hasNextPage endCursor } nodes { ${COMMIT_FIELDS} } } } } } } }`;
const Q_REF_HISTORY = `query($owner:String!,$name:String!,$ref:String!,$author:ID!,$since:GitTimestamp!,$until:GitTimestamp!,$cursor:String){
 repository(owner:$owner,name:$name){ ref(qualifiedName:$ref){ target { ... on Commit {
  history(first:50, after:$cursor, author:{id:$author}, since:$since, until:$until){
   totalCount pageInfo { hasNextPage endCursor } nodes { ${COMMIT_FIELDS} } } } } } } }`;

// ---------- run ----------
/** Whose token is this? null for tokens that can't read /user (the Actions GITHUB_TOKEN). */
function tokenLogin(): string | null {
  try {
    return execFileSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() || null;
  } catch { return null; }
}

/** Classic tokens list their scopes; fine-grained and Actions tokens don't, so this only warns. */
function warnScopes() {
  let status: string;
  try { status = execFileSync('gh', ['auth', 'status'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch { return; }
  const line = status.split('\n').find((l) => /scopes/i.test(l));
  if (!line) return;
  const missing = ['repo', 'read:org'].filter((s) => !line.includes(`'${s}'`));
  if (missing.length) console.log(`  note: gh token lacks ${missing.join(', ')}; some private or org repos may be missed. Fix: gh auth refresh -h github.com -s ${missing.join(',')}`);
}

async function main() {
  const login = config.user.login;
  if (!login || /^your-/.test(login)) fail('Set user.login in wrapped.config.ts to your GitHub username first.');
  const me = tokenLogin();
  const ownerMode = !!me && me.toLowerCase() === login.toLowerCase() && config.privacyMode !== 'public-only';
  const mode = ownerMode ? 'owner' : 'public';
  if (ownerMode) warnScopes();
  fs.mkdirSync(RAW, { recursive: true });
  // A cache from the other mode would mix private and public lists: start over instead.
  const prev = fs.existsSync(path.join(RAW, 'meta.json')) ? JSON.parse(fs.readFileSync(path.join(RAW, 'meta.json'), 'utf8')) : null;
  if (prev && (prev.mode ?? 'owner') !== mode) fail(`${config.paths.raw}/ holds a ${prev.mode ?? 'owner'}-mode cache but this run is ${mode} mode. Delete ${config.paths.raw}/ and run again.`);
  const meta = cached('meta.json', () => ({
    snapshotAt: new Date().toISOString(),
    from: yearStartIso(config.year, config.timezone),
    to: new Date(Math.min(Date.now(), Date.parse(yearStartIso(config.year + 1, config.timezone)))).toISOString(),
    year: config.year,
    timezone: config.timezone,
    mode,
  }));
  console.log(`collecting ${login} (${mode} mode), ${meta.from} .. ${meta.to}`);

  // Months first: in public mode the year's calendar is rebuilt from them.
  const publicView = mode === 'public';
  const perDay = new Map<string, number>();
  const privateRepos = new Set<string>();
  let truncated = 0;
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    const start = m === 1 ? meta.from : yearStartIsoMonth(config.year, m);
    if (start >= meta.to) break;
    const end = m === 12 ? meta.to : minIso(yearStartIsoMonth(config.year, m + 1), meta.to);
    const month = cached(`contrib-month/${mm}.json`, () => {
      const d = gql(contribQuery(publicView), { login, from: start, to: end });
      if (publicView) { const r = toPublicView(d.user.contributionsCollection, config.timezone, true); r.privateRepos.forEach((n) => privateRepos.add(n)); truncated += r.truncated; }
      return d;
    });
    if (publicView) for (const [k, n] of calendarDays(month.user.contributionsCollection)) perDay.set(k, (perDay.get(k) ?? 0) + n);
  }
  const contrib = cached('contributions.json', () => {
    const d = gql(contribQuery(false), { login, from: meta.from, to: meta.to });
    if (publicView) {
      toPublicView(d.user.contributionsCollection, config.timezone, false).privateRepos.forEach((n) => privateRepos.add(n));
      const lost = rebuildCalendar(d.user.contributionsCollection, perDay);
      if (lost) console.log(`  note: ${lost} public contributions fell outside the calendar window`);
    }
    return d;
  });
  if (privateRepos.size) console.log(`  public-only: left out ${privateRepos.size} private repos (GitHub includes them because the token is yours)`);
  if (truncated) console.log(`  note: ${truncated} repo-months had over 100 items of one kind; those days are undercounted`);
  const authorId: string = contrib.user.id;

  const viewer = ownerMode
    ? cached('repos-viewer.json', () => paginate(Q_VIEWER_REPOS, {}, (d) => d.viewer.repositories))
    : cached('repos-user.json', () => paginate(Q_USER_REPOS, { login }, (d) => d?.user?.repositories));
  const contributed = ownerMode
    ? cached('repos-contributed.json', () => paginate(Q_CONTRIBUTED, {}, (d) => d.viewer.repositoriesContributedTo))
    : cached('repos-user-contributed.json', () => paginate(Q_USER_CONTRIBUTED, { login }, (d) => d?.user?.repositoriesContributedTo));
  const orgs: string[] = ownerMode ? cached('orgs.json', () => JSON.parse(gh(['api', 'user/orgs'])!).map((o: any) => o.login)) : [];
  const orgRepos: any[] = [];
  for (const org of [...new Set([...orgs, ...config.extraOrgs])]) {
    const r = cached(`repos-org/${repoFile(org)}.json`, () => paginate(Q_ORG_REPOS, { org }, (d) => d?.organization?.repositories));
    orgRepos.push(...r.nodes);
  }

  const all = new Map<string, any>();
  for (const r of [...viewer.nodes, ...contributed.nodes, ...orgRepos]) {
    if (!r || all.has(r.nameWithOwner)) continue;
    if (!ownerMode && r.isPrivate) continue; // public mode never stores a private repo
    all.set(r.nameWithOwner, r);
  }
  const cc = contrib.user.contributionsCollection;
  const named = new Set<string>();
  for (const k of ['commitContributionsByRepository', 'pullRequestContributionsByRepository', 'issueContributionsByRepository', 'pullRequestReviewContributionsByRepository'])
    for (const x of cc[k]) named.add(x.repository.nameWithOwner);
  for (const n of cc.repositoryContributions.nodes) named.add(n.repository.nameWithOwner);
  for (const n of [...named].filter((n) => !all.has(n))) {
    const [owner, name] = n.split('/');
    const d = cached(`repos-extra/${repoFile(n)}.json`, () => gql(`query($owner:String!,$name:String!){ repository(owner:$owner,name:$name){ ${REPO_FIELDS} } }`, { owner: owner!, name: name! }, true));
    if (d?.repository && (ownerMode || !d.repository.isPrivate)) all.set(n, d.repository);
  }
  cached('repos-all.json', () => [...all.values()]);

  const active = [...all.values()].filter((r) => r.pushedAt >= meta.from || r.createdAt >= meta.from || named.has(r.nameWithOwner));
  console.log(`${all.size} repos visible, ${active.length} with ${config.year} activity`);
  if (!active.length) console.log(`  no ${config.year} activity found for ${login}; the story will be short. Check user.login and year.`);
  const credited = new Map<string, number>(cc.commitContributionsByRepository.map((x: any) => [x.repository.nameWithOwner, x.contributions.totalCount]));

  let i = 0;
  for (const r of active) {
    i++;
    const [owner, name] = r.nameWithOwner.split('/');
    if (!r.defaultBranchRef) continue;
    const label = r.isPrivate ? '(private)' : r.nameWithOwner;
    const commits = cached(`commits/${repoFile(r.nameWithOwner)}.json`, () => {
      say(`  [${i}/${active.length}] ${label}`, i % 10 === 0 || i === active.length ? `  commits: ${i}/${active.length} repos` : undefined);
      return paginate(Q_HISTORY, { owner, name, author: authorId, since: meta.from, until: meta.to }, (d) => d?.repository?.defaultBranchRef?.target?.history);
    });
    // If GitHub credits more commits than the default branch holds, try every other branch.
    if ((credited.get(r.nameWithOwner) ?? 0) > commits.nodes.length) {
      cached(`commits-branches/${repoFile(r.nameWithOwner)}.json`, () => {
        const branches: string[] = JSON.parse(gh(['api', `repos/${owner}/${name}/branches?per_page=100`])!).map((b: any) => b.name);
        const nodes: any[] = [];
        for (const ref of branches) {
          const h = paginate(Q_REF_HISTORY, { owner, name, ref: `refs/heads/${ref}`, author: authorId, since: meta.from, until: meta.to }, (d) => d?.repository?.ref?.target?.history);
          nodes.push(...h.nodes);
        }
        return { branches: branches.length, nodes };
      });
    }
    // READMEs only feed the privacy scan's list of private names; public mode has none.
    if (ownerMode) cached(`readme/${repoFile(r.nameWithOwner)}.json`, () => {
      const out = gh(['api', `repos/${owner}/${name}/readme`, '-H', 'Accept: application/vnd.github.raw'], true);
      return { text: out ? out.slice(0, 6000) : null };
    });
    // Star lists feed one published count that no slide shows yet. Owner mode only: in
    // public mode (often the workflow token, about 1,000 requests an hour) they'd cost the
    // most and store other people's logins for nothing.
    if (ownerMode && r.owner.login === login && r.stargazerCount > 0 && !r.isFork) {
      // Newest first, stopping at the start of the window: popular repos have far more
      // stars than the year needs, and only this year's count.
      cached(`stars/${repoFile(r.nameWithOwner)}.json`, () => {
        const q = `query($owner:String!,$name:String!,$cursor:String){ repository(owner:$owner,name:$name){ stargazers(first:100, after:$cursor, orderBy:{field:STARRED_AT, direction:DESC}){ totalCount pageInfo { hasNextPage endCursor } edges { starredAt node { login } } } } }`;
        const nodes: any[] = []; let cursor: string | null = null; let totalCount = 0;
        do {
          const st: any = gql(q, { owner, name, cursor })?.repository?.stargazers;
          if (!st) break;
          totalCount = st.totalCount;
          const page = st.edges.map((e: any) => ({ starredAt: e.starredAt, login: e.node.login }));
          nodes.push(...page.filter((x: any) => x.starredAt >= meta.from));
          cursor = st.pageInfo.hasNextPage && page.at(-1)?.starredAt >= meta.from ? st.pageInfo.endCursor : null;
        } while (cursor);
        return { totalCount, nodes };
      });
    }
  }

  // Substack: public RSS only. Full HTML stays in the raw cache.
  const social = readYamlIf<any>(path.join(config.paths.content, 'social.yaml'));
  const feed = social?.substack?.feed;
  const feedPath = path.join(RAW, 'substack', 'feed.xml');
  if (feed && !fs.existsSync(feedPath)) {
    const res = await fetch(feed, { headers: { 'User-Agent': 'wrapped-collector' } });
    if (!res.ok) fail(`Substack feed returned ${res.status} (check substack.feed in content/social.yaml)`);
    fs.mkdirSync(path.dirname(feedPath), { recursive: true });
    fs.writeFileSync(feedPath, await res.text());
  }
  await collectBooks(RAW, path.resolve(config.paths.content));
  console.log('done');
}

const yearStartIsoMonth = (year: number, month: number) => zonedMidnightIso(year, month, 1, config.timezone);
const minIso = (a: string, b: string) => (a < b ? a : b);

main();
