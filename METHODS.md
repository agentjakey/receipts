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
only. In public-only mode it's the calendar anyone sees on your profile: private
contributions are in it only if your profile is set to show them, again as a count.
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

## Privacy modes
- `public-only` (default): only public data is read. No private repo appears in any
  form, and repo counts cover public repos only. Words you write by hand in `content/`
  are yours to edit and are not filtered by mode.
- `redact` (needs your own token): private repos count in every total; on screen they are approved
  aliases without links, or redaction bars.
