// Public-only mode with your own token: GitHub includes private contributions, and
// collect must drop every one before writing anything.
import { describe, expect, it } from 'vitest';
import { calendarDays, rebuildCalendar, toPublicView } from '../scripts/lib/public-view.ts';

const LA = 'America/Los_Angeles';
const repo = (name: string, isPrivate: boolean, days: [string, number][]) => ({
  repository: { nameWithOwner: name, isPrivate },
  contributions: { totalCount: days.reduce((s, [, n]) => s + n, 0), nodes: days.map(([occurredAt, commitCount]) => ({ occurredAt, commitCount })) },
});
const item = (name: string, isPrivate: boolean, at: string[]) => ({
  repository: { nameWithOwner: name, isPrivate },
  contributions: { totalCount: at.length, nodes: at.map((occurredAt) => ({ occurredAt })) },
});
// 7am UTC = midnight in LA (PDT): these land on the LA date, not the UTC one.
const cal = (dates: string[]) => ({ totalContributions: 99, weeks: [{ contributionDays: dates.map((date) => ({ date, contributionCount: 9 })) }] });

function sample() {
  return {
    totalCommitContributions: 15, totalPullRequestContributions: 3, totalIssueContributions: 1, totalPullRequestReviewContributions: 0,
    totalRepositoryContributions: 2, totalRepositoriesWithContributedCommits: 2, restrictedContributionsCount: 4, hasAnyRestrictedContributions: true,
    contributionCalendar: cal(['2026-06-01', '2026-06-02', '2026-06-03']),
    commitContributionsByRepository: [repo('me/open', false, [['2026-06-01T07:00:00Z', 2], ['2026-06-02T07:00:00Z', 3]]), repo('me/secret-thing', true, [['2026-06-01T07:00:00Z', 10]])],
    pullRequestContributionsByRepository: [item('me/open', false, ['2026-06-03T18:00:00Z']), item('me/secret-thing', true, ['2026-06-02T18:00:00Z', '2026-06-02T19:00:00Z'])],
    issueContributionsByRepository: [item('me/secret-thing', true, ['2026-06-03T01:00:00Z'])],
    pullRequestReviewContributionsByRepository: [],
    repositoryContributions: { totalCount: 2, nodes: [{ occurredAt: '2026-06-02T20:00:00Z', repository: { nameWithOwner: 'me/open', isPrivate: false } }, { occurredAt: '2026-06-02T20:00:00Z', repository: { nameWithOwner: 'me/secret-thing', isPrivate: true } }] },
  };
}

describe('public view', () => {
  it('drops private repos, re-sums totals and rebuilds the calendar from public days', () => {
    const cc: any = sample();
    const r = toPublicView(cc, LA, true);
    expect(r.dropped).toBe(4);
    expect(r.truncated).toBe(0);
    expect([...r.privateRepos]).toEqual(['me/secret-thing']);
    expect(JSON.stringify(cc)).not.toContain('secret');
    expect(cc.totalCommitContributions).toBe(5);
    expect(cc.totalPullRequestContributions).toBe(1);
    expect(cc.totalIssueContributions).toBe(0);
    expect(cc.totalRepositoryContributions).toBe(1);
    expect(cc.totalRepositoriesWithContributedCommits).toBe(1);
    expect(cc.restrictedContributionsCount).toBe(0);
    expect(Object.fromEntries(calendarDays(cc))).toEqual({ '2026-06-01': 2, '2026-06-02': 4, '2026-06-03': 1 });
    expect(cc.contributionCalendar.totalContributions).toBe(7);
  });

  it('flags a list that holds fewer items than GitHub credits', () => {
    const cc: any = sample();
    cc.pullRequestContributionsByRepository[0].contributions.totalCount = 150;
    expect(toPublicView(cc, LA, true).truncated).toBe(1);
  });

  it('rebuilds a year calendar from month days, and reports days outside it', () => {
    const cc: any = sample();
    toPublicView(cc, LA, false);
    const lost = rebuildCalendar(cc, new Map([['2026-06-01', 2], ['2026-06-03', 1], ['2027-01-01', 5]]));
    expect(lost).toBe(5);
    expect(cc.contributionCalendar.totalContributions).toBe(3);
    expect(JSON.stringify(cc)).not.toContain('secret');
  });
});
