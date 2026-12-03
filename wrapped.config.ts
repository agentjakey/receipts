// The one config file. Set `user` below, commit, and run the "Build and deploy" workflow
// (or `npm run collect && npm run build` on your machine). Words live in content/.

export type PrivacyMode = 'redact' | 'public-only';

export interface WrappedConfig {
  user: { login: string; displayName: string; nickname?: string };
  year: number;
  timezone: string;
  /** public-only: only public repos and public contributions are kept and shown.
   *  redact: private repos count toward totals, names hidden unless you allowlist them.
   *  redact needs your own token: `gh auth login` locally, or a WRAPPED_TOKEN secret in Actions. */
  privacyMode: PrivacyMode;
  /** Owners whose logins may appear on screen (besides you). */
  showOwners: string[];
  /** Orgs you aren't a member of whose repos you still contributed to; collect lists their repos too. */
  extraOrgs: string[];
  /** Slide ids to skip. Every slide can go. The ids:
   *  intro, where-it-started, contributions, coding-clock, languages, quiz, top-repos, sprint,
   *  albums, eras, speedruns, other-github, day-job, writing, memorable-days, beyond, company,
   *  research, off-the-clock, bookshelf, photos, club, summary, outro.
   *  Slides that need content you haven't written (eras, day job, books...) hide on their own. */
  disabledSlides: string[];
  /** Where bookshelf links go: Open Library work pages (default) or a Goodreads search. */
  bookLinks: 'openlibrary' | 'goodreads';
  /** Public site URL once deployed (link previews need it absolute). The GitHub Pages
   *  workflow fills it in for you; set it for Cloudflare Pages or Vercel. */
  siteUrl: string;
  /** "Make your own" link on the last slide, to the template repo. Empty hides it. */
  makeYourOwn: string;
  /** Let search engines index the site. Off by default (noindex header and meta). Link previews work either way. */
  allowIndexing: boolean;
  /** Per-slide auto-advance durations in ms. Missing ids use defaultDurationMs. */
  defaultDurationMs: number;
  durationsMs: Record<string, number>;
  /** Paths, relative to the repo root. */
  paths: { raw: string; content: string; derived: string; snapshot: string };
  /** Synthetic user for the demo, tests and CI. */
  fixture: { login: string; displayName: string; raw: string; content: string; snapshot: string };
}

const config: WrappedConfig = {
  // Your GitHub username and the name to show. Until login is set, the workflow
  // deploys the demo user instead.
  user: { login: 'your-github-username', displayName: 'Your Name' },
  year: 2026,
  // Your time zone (an IANA name such as America/New_York or Europe/Berlin). The
  // coding clock and every "day" are counted in it.
  timezone: 'America/Los_Angeles',
  privacyMode: 'public-only',
  showOwners: [],
  extraOrgs: [],
  // The coding clock shows the hours you work and sleep. Off unless you remove it here.
  disabledSlides: ['coding-clock'],
  bookLinks: 'openlibrary',
  siteUrl: '',
  makeYourOwn: 'https://github.com/agentjakey/receipts',
  allowIndexing: false,
  defaultDurationMs: 7000,
  durationsMs: {},
  paths: {
    raw: 'data/raw',
    content: 'content',
    derived: 'data/derived/stats.json',
    snapshot: 'data/public/snapshot.json',
  },
  fixture: {
    login: 'demo-dev',
    displayName: 'Dee Demo',
    raw: 'data/fixture/raw',
    content: 'data/fixture/content',
    snapshot: 'data/public/snapshot.demo.json',
  },
};

export default config;
