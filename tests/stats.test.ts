import { describe, expect, it } from 'vitest';
import { calendarStats, densify } from '../src/lib/stats/calendar.ts';
import { cleanCommits, clockStats, firstCommit, lineStats, wordStats, type Commit } from '../src/lib/stats/commits.ts';
import { createdStats, languageShare, starStats, topRepos, type RepoLite } from '../src/lib/stats/repos.ts';
import { approxMonth, linkedinStats, substackStats, type LinkedInPost } from '../src/lib/stats/social.ts';
import { addDays, median, toZoned, weekStartSunday, yearStartIso, zonedMidnightIso } from '../src/lib/stats/time.ts';

const LA = 'America/Los_Angeles';
const days = (pairs: [string, number][]) => pairs.map(([date, count]) => ({ date, count }));

describe('time', () => {
  it('addDays crosses year and month boundaries', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('year start is LA midnight (UTC-8)', () => {
    expect(yearStartIso(2026, LA)).toBe('2026-01-01T08:00:00.000Z');
  });
  it('month starts follow DST', () => {
    expect(zonedMidnightIso(2026, 3, 1, LA)).toBe('2026-03-01T08:00:00.000Z'); // still PST
    expect(zonedMidnightIso(2026, 4, 1, LA)).toBe('2026-04-01T07:00:00.000Z'); // PDT
    expect(zonedMidnightIso(2026, 11, 1, LA)).toBe('2026-11-01T07:00:00.000Z'); // DST ends at 2am that day
    expect(zonedMidnightIso(2026, 12, 1, LA)).toBe('2026-12-01T08:00:00.000Z');
  });
  it('converts hours correctly around DST transitions', () => {
    // Spring forward: 2026-03-08 02:00 PST -> 03:00 PDT
    expect(toZoned('2026-03-08T09:59:00Z', LA).hour).toBe(1);
    expect(toZoned('2026-03-08T10:00:00Z', LA).hour).toBe(3);
    // Fall back: 2026-11-01 02:00 PDT -> 01:00 PST, so 1am happens twice
    expect(toZoned('2026-11-01T08:30:00Z', LA).hour).toBe(1);
    expect(toZoned('2026-11-01T09:30:00Z', LA).hour).toBe(1);
  });
  it('assigns late-night UTC times to the previous LA date', () => {
    const z = toZoned('2026-01-01T07:59:00Z', LA);
    expect(z.date).toBe('2025-12-31');
    expect(z.hour).toBe(23);
  });
  it('week starts on Sunday', () => {
    expect(weekStartSunday('2026-01-01')).toBe('2025-12-28');
  });
  it('median handles empty, odd and even', () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(3);
  });
});

describe('calendar', () => {
  it('streak continues across the year boundary', () => {
    const s = calendarStats(days([['2025-12-30', 1], ['2025-12-31', 2], ['2026-01-01', 1], ['2026-01-02', 0], ['2026-01-03', 4]]));
    expect(s.longestStreak).toEqual({ length: 3, start: '2025-12-30', end: '2026-01-01' });
    expect(s.currentStreak).toBe(1);
  });
  it('fills gaps so missing dates break streaks', () => {
    const s = calendarStats(days([['2026-01-01', 1], ['2026-01-02', 1], ['2026-01-05', 1]]));
    expect(s.days).toBe(5);
    expect(s.longestStreak.length).toBe(2);
    expect(s.longestGap).toEqual({ length: 2, start: '2026-01-03', end: '2026-01-04' });
    expect(densify(days([['2026-01-03', 1], ['2026-01-01', 2]])).map((d) => d.date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
  });
  it('finds busiest day, week, month and weekend share', () => {
    // 2026-01-03 is a Saturday, 2026-01-04 a Sunday.
    const s = calendarStats(days([['2026-01-02', 2], ['2026-01-03', 6], ['2026-01-04', 2], ['2026-02-10', 5]]));
    expect(s.busiestDay).toEqual({ date: '2026-01-03', count: 6 });
    expect(s.busiestWeek).toEqual({ start: '2025-12-28', count: 8 });
    expect(s.busiestMonth).toEqual({ month: 1, count: 10 });
    expect(s.weekendShare).toBeCloseTo(8 / 15);
    expect(s.byMonth.slice(0, 2)).toEqual([10, 5]);
  });
  it('handles an empty year without NaN', () => {
    const s = calendarStats([]);
    expect(s).toMatchObject({ total: 0, activeDays: 0, perDay: 0, busiestDay: null, busiestWeek: null, busiestMonth: null, weekendShare: null });
    expect(s.longestStreak.length).toBe(0);
    const z = calendarStats(days([['2026-01-01', 0], ['2026-01-02', 0]]));
    expect(z.weekendShare).toBeNull();
    expect(z.longestGap.length).toBe(2);
  });
});

const c = (oid: string, repo: string, authoredDate: string, extra: Partial<Commit> = {}): Commit => ({ oid, repo, authoredDate, additions: 10, deletions: 2, parents: 1, headline: 'fix thing', ...extra });

describe('commits', () => {
  const from = '2026-01-01T08:00:00Z', to = '2026-12-31T08:00:00Z';
  it('dedupes forks by oid, drops merges and out-of-window commits', () => {
    const all = [
      c('a', 'me/x', '2026-02-01T18:00:00Z'), c('a', 'me/x-fork', '2026-02-01T18:00:00Z'),
      c('b', 'me/x', '2026-02-02T18:00:00Z', { parents: 2 }),
      c('d', 'me/x', '2025-12-31T20:00:00Z'), // Dec 31 in LA: outside
      c('e', 'other/y', '2026-02-03T18:00:00Z'),
    ];
    expect(cleanCommits(all, new Set(['me/x', 'me/x-fork']), from, to).map((x) => x.oid)).toEqual(['a']);
  });
  it('builds the clock in local time with late-night shares', () => {
    const cs = [
      c('1', 'r', '2026-06-01T05:30:00Z'), // Sun May 31 22:30 PDT
      c('2', 'r', '2026-06-01T09:00:00Z'), // Mon 02:00 PDT
      c('3', 'r', '2026-06-01T17:00:00Z'), // Mon 10:00 PDT
      c('4', 'r', '2026-06-02T17:10:00Z'), // Tue 10:10 PDT
    ];
    const k = clockStats(cs, LA);
    expect(k.peakHour).toBe(10);
    expect(k.grid[0]![22]).toBe(1);
    expect(k.after10Share).toBe(0.25);
    expect(k.lateShare).toBe(0.5);
    expect(k.peakWeekday).toBe(1);
  });
  it('empty commit lists give nulls, not NaN', () => {
    const k = clockStats([], LA);
    expect(k.peakHour).toBeNull();
    expect(k.lateShare).toBeNull();
    expect(lineStats([]).medianLinesChanged).toBeNull();
    expect(firstCommit([])).toBeNull();
    expect(wordStats([]).fixShare).toBeNull();
  });
  it('median lines and first commit', () => {
    const cs = [c('1', 'r', '2026-03-01T00:00:00Z', { additions: 1000, deletions: 0 }), c('2', 'r', '2026-02-01T00:00:00Z', { additions: 5, deletions: 5 }), c('3', 'r', '2026-04-01T00:00:00Z', { additions: 20, deletions: 0 })];
    expect(lineStats(cs).medianLinesChanged).toBe(20);
    expect(firstCommit(cs)!.oid).toBe('2');
  });
  it('word stats skip stopwords and count fixes', () => {
    const w = wordStats(['Fix the parser', 'add parser tests', 'fix typo']);
    expect(w.top[0]).toEqual(['fix', 2]);
    expect(w.top.find(([x]) => x === 'the')).toBeUndefined();
    expect(w.fixShare).toBeCloseTo(2 / 3);
  });
});

const repo = (n: string, o: Partial<RepoLite> = {}): RepoLite => ({ nameWithOwner: n, owner: n.split('/')[0]!, isPrivate: false, isFork: false, createdAt: '2026-02-01T00:00:00Z', language: 'TypeScript', languageColor: null, languages: [{ name: 'TypeScript', color: null, size: 100 }], stars: 0, ...o });

describe('repos', () => {
  it('top repos sorted with stable ties', () => {
    expect(topRepos([{ repo: 'b', commits: 3 }, { repo: 'a', commits: 3 }, { repo: 'c', commits: 9 }, { repo: 'z', commits: 0 }], 5).map((r) => r.repo)).toEqual(['c', 'a', 'b']);
  });
  it('language share is commit-weighted and skips forks', () => {
    const m = new Map([
      ['me/a', repo('me/a', { languages: [{ name: 'Python', color: null, size: 50 }, { name: 'TypeScript', color: null, size: 50 }] })],
      ['me/b', repo('me/b')],
      ['me/f', repo('me/f', { isFork: true, languages: [{ name: 'Go', color: null, size: 100 }] })],
    ]);
    const s = languageShare([{ repo: 'me/a', commits: 2 }, { repo: 'me/b', commits: 2 }, { repo: 'me/f', commits: 50 }], m);
    expect(s.map((x) => x.name)).toEqual(['TypeScript', 'Python']);
    expect(s[0]!.share).toBeCloseTo(0.75);
  });
  it('created stats split public, private and forks inside the window', () => {
    const rs = [repo('me/a'), repo('me/b', { isPrivate: true }), repo('me/c', { isFork: true }), repo('me/old', { createdAt: '2025-06-01T00:00:00Z' }), repo('org/x')];
    expect(createdStats(rs, 'me', '2026-01-01T08:00:00Z', '2026-12-31T00:00:00Z')).toEqual({ total: 3, public: 2, private: 1, forks: 1 });
  });
  it('stars exclude self and dedupe people', () => {
    const s = starStats([
      { repo: 'a', login: 'me', starredAt: '2026-03-01T00:00:00Z' },
      { repo: 'a', login: 'pal', starredAt: '2026-03-01T00:00:00Z' },
      { repo: 'b', login: 'pal', starredAt: '2026-04-01T00:00:00Z' },
      { repo: 'b', login: 'old', starredAt: '2025-04-01T00:00:00Z' },
    ], 'me', '2026-01-01T08:00:00Z', '2026-12-31T00:00:00Z');
    expect(s).toEqual({ stars: 2, people: 1 });
  });
});

describe('social', () => {
  const p = (id: string, imp: number, o: Partial<LinkedInPost> = {}): LinkedInPost => ({ id, age: '3mo', label: id, impressions: imp, reactions: 1, comments: 0, reposts: 0, kind: 'build', inWindow: true, ...o });
  it('LinkedIn totals exclude out-of-window posts', () => {
    const s = linkedinStats([p('a', 100), p('b', 900, { kind: 'announce' }), p('old', 5000, { inWindow: false })], '2026-12-02');
    expect(s.posts).toBe(2);
    expect(s.impressions).toBe(1000);
    expect(s.top5.map((x) => x.id)).toEqual(['b', 'a']);
    expect(s.topBuild!.id).toBe('a');
  });
  it('approximate months from relative ages', () => {
    expect(approxMonth('7mo', '2026-12-02')).toBe(5);
    expect(approxMonth('4w', '2026-12-02')).toBe(11);
    expect(approxMonth('soon', '2026-12-02')).toBeNull();
  });
  it('Substack weekly streak counts consecutive weeks', () => {
    const mk = (date: string, words = 100) => ({ date, title: date, link: `https://x.test/${date}`, words, minutes: 1 });
    const s = substackStats([mk('2026-05-13'), mk('2026-05-13'), mk('2026-05-20'), mk('2026-05-27', 900), mk('2026-06-17'), mk('2026-06-24')]);
    expect(s.streak).toEqual({ weeks: 3, first: '2026-05-13', last: '2026-05-27' });
    expect(s.posts).toBe(6);
    expect(s.minutes).toBe(6);
    expect(s.longest!.words).toBe(900);
  });
  it('minutes is null unless every post has a label', () => {
    const s = substackStats([{ date: '2026-01-01', title: 'a', link: 'https://x.test', words: 1, minutes: null }]);
    expect(s.minutes).toBeNull();
  });
});
