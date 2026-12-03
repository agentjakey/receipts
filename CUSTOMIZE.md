# Customize

Nearly everything you'd want to change is in `wrapped.config.ts` or in YAML under
`content/`. You shouldn't need to touch a component to change words, add a memorable
day or drop a slide. Every file here can be edited in GitHub's web editor.

## wrapped.config.ts

| Key | What it does |
| --- | --- |
| `user.login`, `user.displayName`, `user.nickname` | Whose GitHub to read, and the name on the cards |
| `year`, `timezone` | The window (Jan 1 to the day you build) and how days are bucketed |
| `privacyMode` | `public-only` (default) or `redact`, see below |
| `disabledSlides` | Slide ids to leave out. Default `['coding-clock']` |
| `showOwners` | Orgs whose repos may be named on screen (your own login always may) |
| `extraOrgs` | Orgs you aren't a member of but contributed to; their repos get listed too |
| `defaultDurationMs`, `durationsMs` | Auto-advance timing; per-slide overrides by id |
| `bookLinks` | `openlibrary` (default) or `goodreads` for bookshelf links |
| `siteUrl` | Your public URL, for the link preview image. The Pages workflow sets it for you |
| `makeYourOwn` | The "Make your own" link on the last card. Empty hides it |
| `allowIndexing` | `false` (default) sends noindex; `true` lets search engines in |

Slide ids: `intro`, `where-it-started`, `contributions`, `coding-clock`, `languages`,
`quiz`, `top-repos`, `sprint`, `albums`, `eras`, `speedruns`, `other-github`, `day-job`,
`writing`, `memorable-days`, `beyond`, `company`, `research`, `off-the-clock`,
`bookshelf`, `photos`, `club`, `summary`, `outro`. Deep link to one: `/#/s/<id>`.

Data slides hide themselves when there isn't enough to show (the albums slide needs two
albums, the sprint needs three active months, and so on). Content slides hide while
their section in `content/2026.yaml` is empty.

## content/2026.yaml

- `owner`: leave blank to use the name and login from `wrapped.config.ts`. `links` are
  the links the last card can show (`outro_links` picks which).
- `copy`: every line on every card. `{{placeholders}}` are filled from your data; a
  missing key shows as a visible `[slide.key?]` marker, so typos are easy to spot.
- `stamps`: the wording of the small source stamps.
- `clubs`: six clubs, each one metric and a threshold. Change, add or remove them.
- Everything else is yours to write. Each list hides its slide while it's empty.

A filled-in example of every hand-written section (the demo user's file,
`data/fixture/content/2026.yaml`, has all of these too):

```yaml
eras:                                  # the "Your eras" timeline, by month
  - { from: 1, to: 4, name: "Warm-up season", line: "Tutorials and a lot of README edits." }
  - { from: 5, to: 12, name: "Shipping season", line: "Everything got a release tag." }
self_lanes:                            # extra lanes on the same timeline
  - { from: 3, to: 12, label: "New job", source: "Self-reported." }
eras_spotlight: { album: side-projects }   # optional: "<album> shows up from <month>"

speedruns:
  - { name: "jam-game", event: "A weekend game jam", time: "48 hours", line: "Built in a weekend.", url: "https://example.com" }

work_github: { label: "Work GitHub (self-reported)", commits: 120, busiest_day_contributions: 14, longest_streak_days: 4, source: "Self-reported." }
day_job:
  role: "Engineer, Example Co"
  source: "Self-reported."
  lines: ["Shipped the thing.", "Fixed the other thing."]

memorable_days:
  - { date: "2026-04-30", data: busiest_day }          # computed from your calendar
  - { date: "2026-09-12", title: "Launch day", line: "It shipped.", source: "Self-reported." }

beyond:                                # cards: title, line, up to a few facts, a link
  - title: "tide-tables"
    line: "A side project that got real users."
    url: "https://example.com"
    facts: [{ value: "1,234", label: "users" }]
    source: "Self-reported."
company: []                            # same shape as beyond

research:
  published: [{ name: "a-study", line: "What it found, in one line.", url: "https://example.com" }]
  cooking: ["An open question you're still working on?"]
  also: ["One more thing from this year."]
  source: "Self-reported."

off_the_clock:                         # "To name a few": stickers, no captions
  headline: "Trying a little of everything."
  items: ["Running", "Bread", "Chess"]
  stamps: [{ country: "Iceland" }]
  source: "Self-reported."
```

Any number you type by hand needs a `source`; it shows in `?debug=1`. Write to the
reader in second person ("you built"). The build fails on an em dash anywhere in the
project, so use commas, colons or a plain hyphen.

## content/books.yaml

```yaml
total_read:          # optional; leave empty and no total is shown
shelf:
  - { title: "The Fellowship of the Ring", author: "J. R. R. Tolkien", kind: book, series: lotr }
  - { title: "The Left Hand of Darkness", author: "Ursula K. Le Guin", kind: book, featured: true }
  - { title: "The Lottery", author: "Shirley Jackson", kind: story }
```

`kind: story` makes a thin spine and keeps it out of the page total. Books with the same
`series` sit together. `featured: true` stands a book face out (3 to 5 looks right).
Titles are looked up on Open Library when collect runs.

## content/social.yaml

Optional, for the "Writing in public" card. A public newsletter feed (read at collect
time) and LinkedIn numbers you type in from your own analytics. The file has commented
examples.

## Photos

On your machine:

1. Put originals in `photos-inbox/` (gitignored).
2. `npm run photos`: applies orientation, drops all metadata (EXIF, GPS, camera),
   resizes to 1080 px wide, writes `public/photos/`. It fails if any metadata survives.
3. Paste the printed lines under `photos:` and write real alt text.

Don't upload photos straight into `public/photos/` on GitHub: that skips the metadata
strip, and phone photos carry your location.

## Privacy

- `content/privacy.yaml` (committed): albums (groups of public repos) and extra strings
  the build must never publish.
- `content/privacy.local.yaml` (gitignored, your machine only): names for private repos,
  private album members, more denylist entries. Copy `privacy.local.example.yaml`.
- `privacyMode: 'public-only'` (default) counts public repos only. Private contributions
  GitHub returns to your own token are dropped before anything is saved. `'redact'` also reads
  private repos with your own token; they count in totals and show as redaction bars.
- The privacy scan runs on every build and fails on any denylisted string in `dist/` or
  in a tracked file, including normalized forms (case, spacing and punctuation removed).

## Look

Colors and type live in `src/styles.css` (the paper look) and `src/slides/moments.tsx`
(the full-color cards). Animations use only `opacity` and `transform`, and respect
reduced motion.
