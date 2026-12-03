// One view-model for the whole story: values, filled copy, source stamps and source
// notes. Components only decide how it looks. Every number on screen comes from here,
// and every one of them has a SourceNote (shown by ?debug=1).
import type { Snapshot, PublicRepoRef } from '../data/schema.ts';
import config from '../lib/client-config.ts';
import type { Card, Content, Photo } from '../lib/content.ts';
import { dayLabel, fill, floorTo, hourLabel, monthName, monthShort, num, pct, type Vars } from '../lib/format.ts';
import type { SourceNote } from '../player/types.ts';

type Sourced = { stamps: string[]; sources: SourceNote[]; [k: string]: unknown };
export type Model = ReturnType<typeof buildModel>;

/** "2026-12-02" -> "Dec 2" */
const shortDate = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return `${monthShort(m)} ${d}`;
};
const zonedDate = (iso: string, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

export function buildModel(s: Snapshot, content: Content) {
  const copy = (slide: string, key: string): string => {
    const v = content.copy[slide]?.[key];
    return typeof v === 'string' ? v : `[${slide}.${key}?]`;
  };
  const year = String(s.window.year);
  const who = { name: content.owner.display_name, nickname: content.owner.nickname ?? content.owner.display_name.split(' ')[0] ?? '' };
  const f = (slide: string, key: string, vars: Vars = {}) => fill(copy(slide, key), { year, ...who, ...vars });
  const src = (k: string) => s.sources[k] ?? '(source missing)';
  const snapDay = zonedDate(s.snapshotAt, s.window.timezone);
  const stampTpl = { github: 'GitHub API, {{date}}', linkedin: 'LinkedIn, {{date}}', substack: 'Substack RSS, {{date}}', openlibrary: 'Open Library, {{date}}', self: 'Self-reported', ...content.stamps };
  // The fictional demo user: no stamp or source note may suggest a real source.
  const SYNTH = 'Synthetic demo data';
  const stamp = s.synthetic ? { github: SYNTH, linkedin: SYNTH, substack: SYNTH, openlibrary: SYNTH, self: SYNTH } : {
    github: fill(stampTpl.github, { date: shortDate(snapDay) }),
    linkedin: fill(stampTpl.linkedin, { date: shortDate(s.social.linkedin?.snapshot ?? snapDay) }),
    substack: fill(stampTpl.substack, { date: shortDate(snapDay) }),
    openlibrary: fill(stampTpl.openlibrary, { date: shortDate(snapDay) }),
    self: stampTpl.self,
  };
  const window = `Window ${s.window.from.slice(0, 10)} to ${snapDay} (${s.window.timezone}).`;
  const sn = (label: string, value: string | number, source: string): SourceNote => ({ label, value: typeof value === 'number' ? num(value) : value, source: s.synthetic ? `${SYNTH}.` : source });
  const C = s.contributions, cal = s.calendar, clock = s.clock;
  const label = (r: PublicRepoRef | undefined) => (r ? (r.redacted ? null : r.label) : null);
  const repoById = new Map<string, PublicRepoRef>([...s.sprintRepos, ...s.repos.top].map((r) => [r.id, r]));

  // ---- 1 intro
  const intro = { kicker: f('intro', 'kicker'), title: f('intro', 'title'), line: f('intro', 'line'), cta: f('intro', 'cta') };

  // ---- 2 where it started
  const gap = cal.longestGap && cal.longestGap.start === cal.days[0]?.[0] ? cal.longestGap.length : null;
  const fc = s.firstCommit;
  // The "then, N minutes later" beat only reads right within the same day.
  // The "before" card is optional: leave copy.where_it_started.before empty to skip it.
  const hasBefore = !!content.copy.where_it_started?.before;
  const startVars = fc ? { minutesBetween: fc.nextRepoMinutes, firstDate: dayLabel(fc.date) } : {};
  const start = fc && fc.nextRepoMinutes !== null && fc.nextRepoMinutes <= 1440 ? {
    title: f('where_it_started', 'title'),
    beforeLabel: hasBefore ? f('where_it_started', 'before_label') : null, before: hasBefore ? f('where_it_started', 'before') : null, beforeNote: hasBefore ? f('where_it_started', 'before_note') : null,
    afterLabel: f('where_it_started', 'after_label', startVars),
    after: f('where_it_started', 'after', startVars),
    quiet: gap ? f('where_it_started', 'quiet', { quietDays: gap }) : null,
    kicker: f('where_it_started', 'kicker'),
    stamps: [stamp.github, stamp.self],
    sources: [
      sn('first commit', s.hoursHidden ? fc.date : `${fc.date} ${String(fc.hour).padStart(2, '0')}:${String(fc.minute).padStart(2, '0')}`, `${src('clock')} Earliest authored commit in the window (repo redacted).`),
      sn('minutes later', fc.nextRepoMinutes, 'Minutes from that commit to the first commit in a different repo, floored.'),
      ...(gap ? [sn('quiet days', gap, `${src('calendar')} Days with zero contributions before the first active day.`)] : []),
      ...(hasBefore ? [sn(f('where_it_started', 'before_label'), 'not counted', 'Self-reported. Outside the window; shown as contrast only.')] : []),
    ],
  } satisfies Sourced : null;

  // ---- 3 contributions (color moment)
  const perDay = floorTo(C.perDay, 1);
  const busiest = cal.busiestDay && { ...cal.busiestDay, label: dayLabel(cal.busiestDay.date) };
  const contributions = {
    total: C.total, perDay, days: cal.days, busiest,
    window: `${dayLabel(cal.days[0]?.[0] ?? s.window.from.slice(0, 10))} to ${dayLabel(cal.days.at(-1)?.[0] ?? snapDay)}`,
    kicker: f('contributions', 'kicker'), line: f('contributions', 'line', { perDay }),
    streak: cal.longestStreak.length === 0 ? null : f('contributions', 'streak', { activeDays: cal.activeDays, streak: cal.longestStreak.length, streakStart: dayLabel(cal.longestStreak.start ?? snapDay), streakEnd: dayLabel(cal.longestStreak.end ?? snapDay) }),
    stamps: [stamp.github],
    sources: [
      sn('contributions', C.total, `${src('contributions')} ${window}`),
      sn('per day', perDay, `contributions / ${cal.days.length} days in the window, floored to one decimal.`),
      sn('daily strip', `${cal.days.length} days`, src('calendar')),
      sn('active days', cal.activeDays, src('calendar')),
      sn('longest streak', `${cal.longestStreak.length} (${cal.longestStreak.start} to ${cal.longestStreak.end})`, src('calendar')),
    ],
  } satisfies Sourced;

  // ---- 5 coding clock
  const clockM = {
    title: f('coding_clock', 'title'), grid: clock.grid, peakHour: clock.peakHour,
    line: f('coding_clock', 'line', { peakHour: hourLabel(clock.peakHour), lateShare: pct(clock.lateShare) }),
    median: s.lines.medianLinesChanged !== null ? f('coding_clock', 'median', { medianLines: s.lines.medianLinesChanged }) : null,
    coverage: f('coding_clock', 'coverage', { sample: clock.sample, coverage: pct(clock.coverage) }),
    // Optional extra line (the demo uses it to say the clock is off by default in a copy).
    note: typeof content.copy.coding_clock?.note === 'string' ? f('coding_clock', 'note') : null,
    stamps: [stamp.github],
    sources: [
      sn('peak hour', hourLabel(clock.peakHour), `${src('clock')} Hours in ${s.window.timezone}.`),
      sn('10pm to 4am share', `${pct(clock.lateShare)}%`, `${src('clock')} Floored.`),
      sn('median lines', s.lines.medianLinesChanged ?? 'n/a', src('lines')),
      sn('sample', `${num(clock.sample)} of ${num(C.commits)} (${pct(clock.coverage)}%)`, 'Commits still on a branch / commits GitHub credits for the window.'),
    ],
  } satisfies Sourced;

  // ---- 6 languages
  const langs = s.languages.slice(0, 5).map((l) => ({ ...l, pct: pct(l.share) }));
  const languages = langs.length >= 2 ? {
    title: f('languages', 'title'), list: langs,
    line: f('languages', 'line', { lang1: langs[0]!.name, lang2: langs[1]!.name }),
    stamps: [stamp.github],
    sources: langs.map((l) => sn(l.name, `${l.pct}%`, `${src('languages')} Floored to one decimal.`)),
  } satisfies Sourced : null;

  // ---- 7 quiz
  const named = s.repos.top.filter((r) => !r.redacted);
  const answer = s.repos.top[0];
  const quiz = answer && !answer.redacted && named.length >= 3 ? {
    title: f('quiz', 'title'), question: f('quiz', 'question'), hint: f('quiz', 'hint'), right: f('quiz', 'right'), wrong: f('quiz', 'wrong'),
    // Fixed order: the answer sits second so it is never simply the first button.
    options: (() => { const o = named.slice(1, 4); o.splice(Math.min(1, o.length), 0, answer); return o.map((r) => ({ id: r.id, label: r.label! })); })(),
    answerId: answer.id,
    reveal: f('quiz', 'reveal', { answer: answer.label, commits: answer.commits }),
    stamps: [stamp.github],
    sources: [sn('answer', `${answer.label} ${num(answer.commits)}`, src('repoCommits'))],
  } satisfies Sourced : null;

  // ---- 8 top repos (#1 is a color moment)
  const firstLeadMonth = answer ? s.sprint.find((m) => m.top[0]?.id === answer.id)?.month ?? null : null;
  const top = {
    repos: s.repos.top, kicker: f('top_repos', 'kicker'), unit: copy('top_repos', 'unit'),
    classified: copy('top_repos', 'classified'), classifiedMany: copy('top_repos', 'classified_many'),
    numberOne: f('top_repos', 'number_one'),
    privateLine: s.repos.privateWithCommits > 0 ? f('top_repos', 'private', { privateCount: s.repos.privateWithCommits }) : null,
    numberOneLine: answer ? (firstLeadMonth ? f('top_repos', 'number_one_line', { commits: answer.commits, since: monthName(firstLeadMonth) }) : `${num(answer.commits)} ${copy('top_repos', 'unit')}.`) : '',
    stamps: [stamp.github],
    sources: [
      ...s.repos.top.map((r, i) => sn(`#${i + 1}`, `${r.redacted ? 'redacted' : r.label} ${num(r.commits)}`, `${src('repoCommits')}${r.redacted ? ' Private repo: counted, never named.' : r.url ? '' : ' Approved alias, no link.'}`)),
      ...(firstLeadMonth ? [sn('#1 since', monthName(firstLeadMonth), `${src('sprint')} First month it led.`)] : []),
      ...(s.repos.privateWithCommits > 0 ? [sn('private repos with commits', `${s.repos.privateWithCommits} of ${s.repos.withCommits}`, `${src('repoCommits')} Visibility from the repo list. Names never leave the raw cache.`)] : []),
    ],
  } satisfies Sourced;

  // ---- 9 sprint: the #1 repo of every month
  const months = s.sprint.filter((m) => m.top[0]).map((m) => {
    const lead = m.top[0]!;
    const r = repoById.get(lead.id);
    return { month: m.month, id: lead.id, label: label(r) ?? (lead.id.startsWith('redacted') ? null : lead.id), commits: lead.commits, total: m.total };
  });
  let best = { id: '', run: 0 }, cur = { id: '', run: 0 };
  for (const m of months) { cur = m.id === cur.id ? { id: m.id, run: cur.run + 1 } : { id: m.id, run: 1 }; if (cur.run > best.run) best = cur; }
  const bestLabel = label(repoById.get(best.id));
  const sprint = months.length >= 3 ? {
    title: f('sprint', 'title'), months, redacted: copy('sprint', 'redacted'),
    line: f('sprint', 'line', { leaders: new Set(months.map((m) => m.id)).size }),
    held: bestLabel && best.run >= 2 ? f('sprint', 'held', { leader: bestLabel, run: best.run }) : null,
    stamps: [stamp.github],
    sources: months.map((m) => sn(monthShort(m.month), `${m.label ?? 'redacted'} ${m.commits} of ${m.total}`, src('sprint'))),
  } satisfies Sourced : null;


  // ---- 11 albums
  const albumList = [...s.albums].filter((a) => a.commits > 0).sort((a, b) => b.commits - a.commits).slice(0, 6)
    .map((a) => ({ id: a.id, title: a.title, commits: a.commits, repos: f('albums', 'tracks', { repos: a.repos }), lead: a.tracks.find((t) => t.label)?.label ?? null }));
  const shipped = s.social.linkedin?.shippedAndTold ?? null;
  const albums = albumList.length >= 2 ? {
    title: f('albums', 'title'), line: f('albums', 'line'), list: albumList,
    shipped: shipped ? f('albums', 'shipped', { shipped }) : null,
    stamps: shipped ? [stamp.github, stamp.linkedin] : [stamp.github],
    sources: [
      ...albumList.map((a) => sn(a.title, `${num(a.commits)} commits`, src('albums'))),
      ...(shipped ? [sn('shipped and told', shipped, `${src('linkedin')} Posts linked to a public repo by hand.`)] : []),
    ],
  } satisfies Sourced : null;

  // ---- 12 eras: lanes on one timeline
  const albumTitle = new Map(s.albums.map((a) => [a.id, a.title]));
  const monthLead = s.albumMonths.map((m) => {
    const e = Object.entries(m.shares).sort((a, b) => b[1] - a[1]);
    return { month: m.month, album: e[0]?.[0] ?? null, share: e[0]?.[1] ?? 0, shares: m.shares };
  });
  const spot = content.eras_spotlight;
  const spotStart = spot ? s.albumMonths.find((m) => (m.shares[spot.album] ?? 0) >= (spot.share ?? 0.1))?.month ?? null : null;
  const spotTitle = spot ? albumTitle.get(spot.album) ?? spot.album : '';
  const streak = s.social.substack?.streak ?? null;
  const writingLane = streak?.first && streak.last ? { from: Number(streak.first.slice(5, 7)), to: Number(streak.last.slice(5, 7)), label: f('eras', 'writing_lane', { weeks: streak.weeks }) } : null;
  const eras = content.eras?.length ? {
    title: f('eras', 'title'), dataLane: copy('eras', 'data_lane'), selfLane: copy('eras', 'self_lane'),
    eras: content.eras, months: monthLead, albumTitle: Object.fromEntries(albumTitle),
    selfLanes: content.self_lanes ?? [], writingLane,
    spotlightNote: spotStart ? f('eras', 'spotlight_note', { month: monthName(spotStart), album: spotTitle }) : null,
    stamps: [stamp.github, stamp.self],
    sources: [
      ...monthLead.filter((m) => m.album).map((m) => sn(monthShort(m.month), `${albumTitle.get(m.album!) ?? m.album} ${pct(m.share)}%`, `${src('albums')} Top project group by that month's commits.`)),
      ...(spotStart ? [sn(`${spotTitle} from`, monthName(spotStart), `First month the ${spotTitle} group held ${Math.round(100 * (spot!.share ?? 0.1))}% or more of commits.`)] : []),
      ...(content.self_lanes ?? []).map((l) => sn('lane', l.label, l.source)),
      ...(streak ? [sn('writing lane', `${streak.weeks} weeks`, src('substack'))] : []),
      sn('era names', 'manual', `Named by ${content.owner.display_name}; boundaries checked against the monthly data above.`),
    ],
  } satisfies Sourced : null;

  // ---- 13 speedruns
  const speedruns = content.speedruns?.length ? {
    title: f('speedruns', 'title'), line: f('speedruns', 'line'), list: content.speedruns,
    stamps: [stamp.self], sources: [sn('buildathon builds', content.speedruns.length, `Self-reported by ${content.owner.display_name}.`)],
  } satisfies Sourced : null;

  // ---- 14 the other GitHub (+ day job)
  const w = content.work_github;
  const other = w ? {
    title: f('other_github', 'title'), line: f('other_github', 'line'),
    labels: { personal: copy('other_github', 'personal'), work: copy('other_github', 'work'), commits: copy('other_github', 'commits'), busiest: copy('other_github', 'busiest'), streak: copy('other_github', 'streak') },
    personal: { commits: C.commits, busiest: cal.busiestDay?.count ?? 0, streak: cal.longestStreak.length },
    work: { commits: w.commits, busiest: w.busiest_day_contributions, streak: w.longest_streak_days },
    stamps: [stamp.github, stamp.self],
    sources: [
      sn('this one: commits', C.commits, src('contributionTypes')),
      sn('this one: busiest day', cal.busiestDay?.count ?? 0, src('calendar')),
      sn('this one: streak', cal.longestStreak.length, src('calendar')),
      sn('work: commits / busiest / streak', `${w.commits} / ${w.busiest_day_contributions} / ${w.longest_streak_days}`, w.source),
    ],
  } satisfies Sourced : null;
  const dayJob = content.day_job?.lines.length ? {
    title: f('day_job', 'title'), role: content.day_job.role, lines: content.day_job.lines,
    stamps: [stamp.self], sources: [sn('prototypes', 4, content.day_job.source)],
  } satisfies Sourced : null;

  // ---- 15 writing in public: the newsletter and LinkedIn on one page
  const sub = s.social.substack;
  const li = s.social.linkedin;
  const writing = (sub && sub.posts > 0) || (li && li.posts > 0) ? {
    title: f('writing', 'title'),
    substack: sub && sub.posts > 0 ? {
      name: sub.name, url: sub.url,
      line: sub.streak ? f('writing', 'substack', { name: sub.name, launch: dayLabel(sub.launch ?? snapDay), streakWeeks: sub.streak.weeks }) : null,
      stats: [
        { value: num(sub.posts), label: copy('writing', 'posts') },
        ...(sub.minutes ? [{ value: num(sub.minutes), label: copy('writing', 'minutes') }] : []),
        ...(sub.subscribers ? [{ value: num(sub.subscribers), label: copy('writing', 'subscribers') }] : []),
      ],
    } : null,
    linkedin: li && li.posts > 0 ? {
      line: f('writing', 'linkedin', { posts: li.posts, impressions: li.impressions }), unit: copy('writing', 'unit'), top: li.top5.slice(0, 3),
    } : null,
    stamps: [...(sub && sub.posts > 0 ? [stamp.substack] : []), ...(li && li.posts > 0 ? [stamp.linkedin] : []), ...(sub?.subscribers ? [stamp.self] : [])],
    sources: [
      ...(sub && sub.posts > 0 ? [
        sn('newsletter posts', sub.posts, src('substack')),
        ...(sub.minutes ? [sn('minutes', sub.minutes, src('substack'))] : []),
        ...(sub.streak ? [sn('weekly streak', `${sub.streak.weeks} (${sub.streak.first} to ${sub.streak.last})`, src('substack'))] : []),
        ...(sub.subscribers ? [sn('subscribers', sub.subscribers, src('subscribers'))] : []),
      ] : []),
      ...(li && li.posts > 0 ? [
        sn('LinkedIn posts / impressions', `${li.posts} / ${num(li.impressions)}`, `${src('linkedin')} Snapshot ${li.snapshot}. In-window posts only.`),
        ...li.top5.slice(0, 3).map((p, i) => sn(`post #${i + 1}`, num(p.impressions), src('linkedin'))),
      ] : []),
    ],
  } satisfies Sourced : null;

  // ---- 17 memorable days
  const moments = (content.memorable_days ?? []).flatMap((m) => {
    if (m.data === 'busiest_day') return busiest ? [{ date: dayLabel(busiest.date), title: f('memorable', 'busiest', { count: busiest.count }), line: null as string | null, data: true }] : [];
    if (!m.title) return [];
    const [, mm, dd] = m.date.split('-').map(Number);
    return [{ date: dd ? dayLabel(m.date) : monthName(mm!), title: m.title, line: m.line ?? null, data: false }];
  });
  const memorable = moments.length ? {
    title: f('memorable', 'title'), list: moments,
    stamps: moments.some((m) => m.data) ? [stamp.github, stamp.self] : [stamp.self],
    sources: [
      ...(busiest && moments.some((m) => m.data) ? [sn('busiest day', `${busiest.date} (${busiest.count})`, src('calendar'))] : []),
      sn('other days', moments.filter((m) => !m.data).length, `Self-reported by ${content.owner.display_name}.`),
    ],
  } satisfies Sourced : null;

  // ---- 18-20 cards
  const cards = (key: 'beyond' | 'company', list: Card[] | undefined) => list?.length ? {
    title: f(key, 'title'), list,
    stamps: [stamp.self],
    sources: list.flatMap((c) => (c.facts ?? []).map((x) => sn(`${c.title}: ${x.label}`, x.value, c.source ?? 'Self-reported.'))),
  } satisfies Sourced : null;
  const beyond = cards('beyond', content.beyond);
  const company = cards('company', content.company);
  const r = content.research;
  const research = r && (r.published?.length || r.cooking?.length) ? {
    title: f('research', 'title'), cookingTitle: copy('research', 'cooking'), cookingNote: copy('research', 'cooking_note'), alsoTitle: copy('research', 'also'),
    published: r.published ?? [], cooking: r.cooking ?? [], also: r.also ?? [],
    stamps: [stamp.self], sources: [sn('learning group', '50+', r.source ?? 'Self-reported.')],
  } satisfies Sourced : null;

  // ---- 21 to name a few
  const oc = content.off_the_clock;
  const offclock = oc && oc.items?.length ? {
    title: f('off_the_clock', 'title'), headline: oc.headline ?? '', items: oc.items, placesTitle: copy('off_the_clock', 'places'), places: oc.stamps ?? [],
    stamps: [stamp.self], sources: [sn('countries stamped', (oc.stamps ?? []).length, oc.source ?? 'Self-reported.')],
  } satisfies Sourced : null;

  // ---- 22 bookshelf (a partial shelf; no total unless total_read is set)
  const shelf = s.shelf.books;
  const counted = shelf.filter((b) => b.kind === 'book' && b.pages !== null);
  const pages = counted.reduce((a, b) => a + b.pages!, 0);
  // 2 pages per leaf, 0.1 mm per leaf (METHODS.md). Floored to a millimetre.
  const thick = (p: number) => Math.floor(p / 200 * 10) / 10;
  const cm = thick(pages);
  const longest = [...counted].sort((a, b) => b.pages! - a.pages!)[0];
  const goodreads = (b: { title: string; author: string }) => `https://www.goodreads.com/search?q=${encodeURIComponent(`${b.title} ${b.author}`)}`;
  const bookshelf = shelf.length ? {
    title: f('bookshelf', 'title'), line: f('bookshelf', 'line'),
    pages: counted.length ? f('bookshelf', 'pages', { pages: num(pages) }) : null,
    stack: longest && counted.length > 1 ? f('bookshelf', 'stack', { cm: cm.toFixed(1), longest: longest.title, longestCm: thick(longest.pages!).toFixed(1) }) : null,
    open: config.bookLinks === 'goodreads' ? 'Goodreads' : copy('bookshelf', 'open'), close: copy('bookshelf', 'close'), story: copy('bookshelf', 'story'),
    totalLine: s.shelf.totalRead ? f('bookshelf', 'total', { count: num(s.shelf.totalRead) }) : null,
    books: shelf.map((b) => ({ ...b, link: config.bookLinks === 'goodreads' ? goodreads(b) : b.url })),
    stamps: counted.length ? [stamp.openlibrary, stamp.self] : [stamp.self],
    sources: [
      sn('books on this shelf', shelf.length, 'Self-reported. A partial shelf, not a total.'),
      ...(counted.length ? [
        sn('approx. pages', pages, `${src('shelf')} ${counted.length} books with a count; ${shelf.length - counted.length} left out.`),
        sn('stack height', `${cm.toFixed(1)} cm`, 'Pages / 2 leaves x 0.1 mm per leaf, floored to a millimetre. Same rule for the thickest book.'),
      ] : []),
      ...(s.shelf.totalRead ? [sn('books read', s.shelf.totalRead, 'Self-reported total.')] : []),
    ],
  } satisfies Sourced : null;
  const photoList: Photo[] = (content.photos ?? []).filter((p) => p.src && p.alt);
  const photos = photoList.length ? { title: f('photos', 'title'), list: photoList, stamps: [] as string[], sources: [] as SourceNote[] } satisfies Sourced : null;

  // ---- 24 club (color moment)
  const earlyHours = clock.hours.slice(5, 9).reduce((a, b) => a + b, 0);
  const hoursTotal = clock.hours.reduce((a, b) => a + b, 0);
  const metrics: Record<string, { value: number; show: string; source: string }> = {
    busiestWeekShare: { value: cal.busiestWeek && C.total ? cal.busiestWeek.count / C.total : 0, show: pct(cal.busiestWeek && C.total ? cal.busiestWeek.count / C.total : 0), source: `${src('calendar')} Busiest week / total contributions.` },
    lateShare: { value: clock.lateShare ?? 0, show: pct(clock.lateShare), source: src('clock') },
    weekendShare: { value: cal.weekendShare ?? 0, show: pct(cal.weekendShare), source: src('calendar') },
    longestStreak: { value: cal.longestStreak.length, show: String(cal.longestStreak.length), source: src('calendar') },
    earlyShare: { value: hoursTotal ? earlyHours / hoursTotal : 0, show: pct(hoursTotal ? earlyHours / hoursTotal : 0), source: `${src('clock')} Commits authored 5am to 9am.` },
    languagesOver10: { value: s.languages.filter((l) => l.share >= 0.1).length, show: String(s.languages.filter((l) => l.share >= 0.1).length), source: src('languages') },
  };
  // With the coding clock off, clubs that read the hour of day sit out.
  const hourMetrics = new Set(['lateShare', 'earlyShare']);
  const scored = (content.clubs ?? []).filter((c) => metrics[c.metric] && !(s.hoursHidden && hourMetrics.has(c.metric))).map((c) => ({ ...c, score: metrics[c.metric]!.value / c.threshold, show: metrics[c.metric]!.show }));
  const pick = [...scored].sort((a, b) => b.score - a.score)[0];
  const roles = (content.copy.club?.roles ?? {}) as Record<string, string>;
  const club = pick && pick.score > 0 ? {
    title: f('club', 'title'), line: f('club', 'line'),
    clubs: scored.map((c) => ({ id: c.id, name: c.name, rule: c.rule, mine: c.id === pick.id })),
    mine: { name: pick.name, line: fill(pick.line, { value: pick.show }), role: f('club', 'role', { role: roles[pick.score >= 1.5 ? 'founding' : pick.score >= 1 ? 'member' : 'honorary'] ?? '' }) },
    stamps: [stamp.github],
    sources: scored.map((c) => sn(c.name, `${c.show} (score ${floorTo(c.score, 2)})`, `${metrics[c.metric]!.source} Rule: ${c.rule}. score = value / threshold.`)),
  } satisfies Sourced : null;

  // ---- 25 summary
  const lang = s.languages[0];
  const summary = {
    title: f('summary', 'title'), kicker: f('summary', 'kicker'),
    rows: [
      { label: 'Contributions', value: num(C.total) },
      { label: 'Active days', value: num(cal.activeDays) },
      { label: 'Longest streak', value: `${cal.longestStreak.length} days` },
      ...(s.hoursHidden ? [] : [{ label: 'Peak hour', value: hourLabel(clock.peakHour) }]),
      { label: 'Top genre', value: lang ? lang.name : 'n/a' },
      { label: 'Busiest day', value: cal.busiestDay ? dayLabel(cal.busiestDay.date) : 'n/a' },
    ],
    top5: s.repos.top.map((x, i) => ({ rank: i + 1, label: x.label, commits: x.commits })),
    stamps: [stamp.github],
    sources: [contributions.sources[0]!, ...contributions.sources.slice(-2), ...(s.hoursHidden ? [] : [clockM.sources[0]!]), ...(languages ? languages.sources.slice(0, 1) : []), ...top.sources.slice(0, 5)],
  } satisfies Sourced;

  // ---- 26 outro (color moment)
  const outro = {
    line: f('outro', 'line'), replay: copy('outro', 'replay'),
    make: config.makeYourOwn ? { label: typeof content.copy.outro?.make_your_own === 'string' ? content.copy.outro.make_your_own : 'Make your own', url: config.makeYourOwn } : null,
    links: (content.outro_links ?? []).map((l) => ({ label: l.label, url: content.owner.links[l.key] })).filter((l): l is { label: string; url: string } => !!l.url),
    stamps: [] as string[], sources: [] as SourceNote[],
  };

  return {
    year: s.window.year, name: content.owner.display_name, footer: content.footer, snapDay,
    intro, start, contributions, clock: s.hoursHidden ? null : clockM, languages, quiz, top, sprint, albums, eras,
    speedruns, other, dayJob, writing, memorable, beyond, company, research, offclock, bookshelf, photos, club, summary, outro,
  };
}
