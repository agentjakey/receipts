# Methods

How every number in a Wrapped is computed, and where it stops being exact. Append
`?debug=1` to the URL to see, on every slide, each number with its source; the small
stamps on the slides ("GitHub API, Dec 2", "LinkedIn, Dec 2", "Self-reported") say the
same thing in brief.

## Ground rules
- No hardcoded numbers. Every figure comes from `data/public/snapshot.json` (built from
  the GitHub API by `collect`, `derive` and `publish`) or from `content/*.yaml`, where each
  manual fact carries a `source`.
- No rounding up. Shares and averages are floored (one decimal for percentages and
  per-day figures). Counts are exact.
- No invented percentiles or comparisons to other people.

## Window
January 1 of `year` to the snapshot date (the day collect first ran), in the `timezone`
from `wrapped.config.ts`. Days are bucketed in that timezone. Weeks start on Sunday.

## Contributions, active days, streak
GitHub's `contributionsCollection` for the window: the sum of the contribution calendar.
With your own token (redact mode) that includes your private contributions, as numbers
only. In public-only mode only contributions to public repos count: private repos are
dropped from every list, the totals are summed again from public repos, and each
calendar day is rebuilt from the per-day contributions to public repos, keyed in your
timezone. (With nothing dropped, that rebuild matches GitHub's calendar day for day.)
This holds when your token can see private repos too, as it does after `gh auth login`.
Per day = total / days in the window, floored to one decimal. Active days are days with
at least one contribution; the longest streak is the longest run of consecutive active days.

## Coding clock and lines
Built from commits still reachable on a branch (deduped by SHA, merges excluded), with
authored timestamps converted to the window's timezone. If history was rewritten, this
sample is smaller than GitHub's credited total; the slide states the coverage
(sample / credited commits). The coding clock is off by default; while it is off, the
hour-of-day data is blanked before publishing, and the clubs and summary that use it
leave it out. Median lines = additions + deletions per commit over the
same sample.

## Languages
Weighting: each repo's language bytes, weighted by GitHub's credited commit count for that
repo (this includes commits no longer on any branch, so rewritten histories still count).
Forks excluded. Shares are floored to one decimal.

## Top repos, the sprint, albums
- Top repos: GitHub's own per-repo commit counts (`commitContributionsByRepository`),
  private repos included in redact mode. A private repo is shown under an approved alias with no link,
  or as a redaction bar. The private repo count under the top five is the number of
  private repos with at least one commit in the window.
- The sprint: the same query, once per calendar month; the #1 repo of each month.
- Albums: repos grouped into projects by a manual mapping; album commits are the sum of
  its repos' counts.
- The quiz asks which of up to four named repos had the most commits; the options and the answer
  come from the same counts.

## Eras
Era names and month ranges are written by hand in `content/<year>.yaml`. The "from your
commits" lane shows which album led each month by commit share; the self-reported lanes
(day job, newsletter) are typed in and labelled as such.

## The other GitHub, day job, memorable days, cards
Self-reported: typed into `content/<year>.yaml` with a `source`, never fetched. The work
GitHub numbers are not queried. Memorable days mix one computed day (the busiest day,
from the calendar) with dated events written by hand. The optional "before" card on
"Where it started" is outside the window and shown only as contrast.

## Writing in public
- Newsletter: the public RSS feed gives post dates, titles, links and word counts. Read
  minutes, if you add them, are typed in by hand. The weekly streak counts
  consecutive weeks with a post. Subscribers: the Substack dashboard, typed in by hand.
- LinkedIn: typed in by hand from LinkedIn's own analytics on the snapshot date (shown
  on the stamp). Never scraped. Per-month figures are approximate.

## Your club
Each club has one metric and a threshold (`clubs:` in the content file). Score =
metric / threshold; the club with the highest score wins. Role: founding member at 1.5 or
more, member at 1 or more, honorary below that. The metrics:

| Club | Metric |
| --- | --- |
| The Sprinters | busiest week's contributions / all contributions |
| Night Shift | share of sampled commits between 10pm and 4am |
| Weekenders | share of contributions on Saturday or Sunday |
| Marathoners | longest streak, in days |
| Early Birds | share of sampled commits between 5am and 9am |
| Polyglots | languages at 10% or more |

## Bookshelf
A partial shelf from `content/books.yaml`, not a count of everything read; no total is
shown unless `total_read` is filled in. Links and page counts come from the Open Library
search API (`number_of_pages_median` for the matched work), fetched once at collect time
and cached in `data/raw/openlibrary/`. A failed lookup falls back to an Open Library search
link. Short stories, and books without a count, stay out of the page total.
Stack height assumes 2 pages per leaf and 0.1 mm per leaf (typical book paper), so
height in cm = pages / 200, floored to a millimetre. The page total is approximate.

## Summary card and share cards
The receipt repeats numbers from the slides above, nothing new. Its barcode is
decorative: drawn from a fixed seed, it encodes nothing. The share cards are rendered at
build time from the same public snapshot as the site.

## The demo user
Dee Demo is made up. The demo's numbers come from a generator (`scripts/fixture.ts`) that
writes a synthetic raw cache, so every stamp on the demo reads "Synthetic demo data" and
so does every source note in `?debug=1`. The demo shows every slide, including the coding
clock, which is off by default in your own copy.

## Privacy scan
Every build ends with `npm run scan:privacy`. It prints, for example, "153 files checked
against 12 hidden strings from your data and 514 planted in the demo data":

- **Hidden strings from your data**: built from your raw cache after collect. Names of
  repos that can't be named on screen (private repos, and repos owned by someone else
  unless that owner is in `showOwners`), their owners, README titles, and the SHAs and messages
  of their commits, plus anything under `deny:` in your privacy files.
- **Planted in the demo data**: the demo generator plants fake private repo names,
  SHAs and commit messages. They're always on the list, so demo data can't ship in your
  site by mistake (and the demo can't leak its own "private" repos).

The scan fails the build if any of them appears in `dist/` or in any file git tracks,
including normalized forms (case, spacing and punctuation removed).

## Privacy modes
- `public-only` (default): only public data is kept. GitHub includes your private
  contributions when the token is yours; collect drops them before writing anything to
  `data/raw/`, and the run log says how many private repos it left out. No private repo
  appears in any form, and repo counts cover public repos only. Words you write by hand in `content/`
  are yours to edit and are not filtered by mode.
- `redact` (needs your own token): private repos count in every total; on screen they are approved
  aliases without links, or redaction bars.
