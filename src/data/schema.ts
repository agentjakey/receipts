import { z } from 'zod';

// The public snapshot: the only data the site ever sees.
// Every number carries a source key; `sources` explains each key for ?debug=1.

const repoRef = z.object({
  id: z.string(),
  label: z.string().nullable(),
  url: z.string().url().nullable(),
  redacted: z.boolean(),
  commits: z.number().int().nonnegative(),
  language: z.string().nullable(),
  color: z.string().nullable(),
});

const run = z.object({ length: z.number().int(), start: z.string().nullable(), end: z.string().nullable() });

export const snapshotSchema = z.object({
  version: z.literal(1),
  snapshotAt: z.string(),
  window: z.object({ from: z.string(), to: z.string(), timezone: z.string(), year: z.number().int() }),
  user: z.object({ login: z.string(), displayName: z.string() }),
  privacyMode: z.enum(['redact', 'public-only']),
  contributions: z.object({
    total: z.number().int(),
    perDay: z.number(),
    commits: z.number().int(),
    pullRequests: z.number().int(),
    issues: z.number().int(),
    reviews: z.number().int(),
    reposCreated: z.number().int(),
    restricted: z.number().int(),
    reposContributedTo: z.number().int(),
  }),
  calendar: z.object({
    days: z.array(z.tuple([z.string(), z.number().int()])),
    activeDays: z.number().int(),
    longestStreak: run,
    currentStreak: z.number().int(),
    longestGap: run,
    busiestDay: z.object({ date: z.string(), count: z.number().int() }).nullable(),
    busiestWeek: z.object({ start: z.string(), count: z.number().int() }).nullable(),
    busiestMonth: z.object({ month: z.number().int(), count: z.number().int() }).nullable(),
    byMonth: z.array(z.number().int()).length(12),
    weekendShare: z.number().nullable(),
  }),
  /** True when the coding clock is turned off: every hour-of-day value is blanked at publish. */
  hoursHidden: z.boolean().default(false),
  /** True for the fictional demo user: every stamp and source note says so. */
  synthetic: z.boolean().default(false),
  clock: z.object({
    grid: z.array(z.array(z.number().int()).length(24)).length(7),
    hours: z.array(z.number().int()).length(24),
    weekdays: z.array(z.number().int()).length(7),
    peakHour: z.number().int().nullable(),
    peakWeekday: z.number().int().nullable(),
    after10Share: z.number().nullable(),
    lateShare: z.number().nullable(),
    sample: z.number().int(),
    coverage: z.number().nullable(),
  }),
  lines: z.object({ medianLinesChanged: z.number().nullable(), sample: z.number().int() }),
  firstCommit: z.object({ at: z.string(), date: z.string(), hour: z.number().int(), minute: z.number().int(), nextRepoMinutes: z.number().int().nullable(), repo: repoRef.nullable() }).nullable(),
  languages: z.array(z.object({ name: z.string(), color: z.string().nullable(), share: z.number() })),
  repos: z.object({
    top: z.array(repoRef),
    privateWithCommits: z.number().int(),
    withCommits: z.number().int(),
    created: z.object({ total: z.number().int(), public: z.number().int(), private: z.number().int(), forks: z.number().int() }),
  }),
  sprint: z.array(z.object({ month: z.number().int(), total: z.number().int(), top: z.array(z.object({ id: z.string(), commits: z.number().int() })) })),
  sprintRepos: z.array(repoRef),
  albums: z.array(z.object({ id: z.string(), title: z.string(), commits: z.number().int(), repos: z.number().int(), tracks: z.array(repoRef) })),
  albumMonths: z.array(z.object({ month: z.number().int(), shares: z.record(z.string(), z.number()) })),
  stars: z.object({ stars: z.number().int(), people: z.number().int() }),
  words: z.object({ top: z.array(z.tuple([z.string(), z.number().int()])), fixShare: z.number().nullable(), sample: z.number().int() }),
  social: z.object({
    linkedin: z.object({
      snapshot: z.string(),
      posts: z.number().int(), impressions: z.number().int(), reactions: z.number().int(), comments: z.number().int(), reposts: z.number().int(),
      top5: z.array(z.object({ id: z.string(), label: z.string(), impressions: z.number().int() })),
      topBuild: z.object({ id: z.string(), label: z.string(), impressions: z.number().int() }).nullable(),
      approxByMonth: z.array(z.number().int()).length(12),
      shippedAndTold: z.number().int(),
    }).nullable(),
    substack: z.object({
      name: z.string(), url: z.string().url(),
      posts: z.number().int(), launch: z.string().nullable(), words: z.number().int(), minutes: z.number().int().nullable(),
      longest: z.object({ title: z.string(), link: z.string().url(), minutes: z.number().int().nullable(), words: z.number().int() }).nullable(),
      streak: z.object({ weeks: z.number().int(), first: z.string().nullable(), last: z.string().nullable() }),
      items: z.array(z.object({ date: z.string(), title: z.string(), link: z.string().url(), words: z.number().int(), minutes: z.number().int().nullable() })),
      subscribers: z.number().int().nullable(),
    }).nullable(),
  }),
  shelf: z.object({
    totalRead: z.number().int().positive().nullable(),
    books: z.array(z.object({
      title: z.string(), author: z.string(), kind: z.enum(['book', 'story']), series: z.string().nullable(), featured: z.boolean(),
      url: z.string().url().refine((u) => u.startsWith('https://openlibrary.org/'), 'Open Library links only'), found: z.boolean(), pages: z.number().int().positive().nullable(),
    })),
  }),
  sources: z.record(z.string(), z.string()),
});

export type Snapshot = z.infer<typeof snapshotSchema>;
export type PublicRepoRef = z.infer<typeof repoRef>;
