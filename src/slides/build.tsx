// The tracklist. Field notes is the base; four color moments (contributions, the #1
// reveal, the club, the outro). A slide whose data or content is missing drops out.
import type { Snapshot } from '../data/schema.ts';
import type { Content } from '../lib/content.ts';
import { num } from '../lib/format.ts';
import type { SlideDef } from '../player/types.ts';
import { buildModel } from './model.ts';
import { COLOR, ClubMoment, ContributionsMoment, OutroMoment } from './moments.tsx';
import {
  Albums, Bookshelf, Cards, Clock, DayJob, Eras, Intro, Languages, Memorable, OffClock, OtherGithub,
  PAPER, Photos, Quiz, Research, Speedruns, Sprint, Summary, Writing, TopRepos, WhereItStarted,
} from './paper.tsx';

type Def = Omit<SlideDef, 'palette' | 'stamps' | 'sources'> & Partial<Pick<SlideDef, 'palette' | 'stamps' | 'sources'>>;

export function buildSlides(s: Snapshot, content: Content, disabled: string[] = []): SlideDef[] {
  const m = buildModel(s, content);
  const out: (Def | null)[] = [];
  const add = <T extends { stamps: string[]; sources: SlideDef['sources'] } | null>(d: T, def: (d: NonNullable<T>) => Def) => {
    // Deduped: the demo labels every source "Synthetic demo data".
    out.push(d ? { stamps: [...new Set(d.stamps)], sources: d.sources, ...def(d as NonNullable<T>) } : null);
  };
  const topSr = m.top.repos.map((r, i) => `${i + 1}, ${r.redacted ? 'a redacted private repo' : r.label}, ${num(r.commits)} commits`).join('; ');

  out.push({ id: 'intro', title: 'Cold open', durationMs: 5000, sr: `${m.intro.title} ${m.intro.line}`, render: ({ reduced }) => <Intro m={m} reduced={reduced} /> });
  add(m.start, (d) => ({ id: 'where-it-started', title: 'Where it started', sr: `${d.before ? `${d.beforeLabel}: ${d.before} ` : ''}${d.afterLabel}: ${d.after} ${d.kicker}`, render: ({ reduced }) => <WhereItStarted d={d} reduced={reduced} /> }));
  add(m.contributions, (d) => ({ id: 'contributions', title: 'Contributions', look: 'color', palette: COLOR.contributions, sr: `${num(d.total)} contributions in ${m.year}. ${d.line} ${d.streak ?? ''}`, render: ({ active, reduced }) => <ContributionsMoment d={d} active={active} reduced={reduced} /> }));
  add(m.clock, (d) => ({ id: 'coding-clock', title: 'Coding clock', durationMs: 9000, sr: `${d.line} ${d.median ?? ''} ${d.coverage}`, render: ({ reduced }) => <Clock d={d} reduced={reduced} /> }));
  add(m.languages, (d) => ({ id: 'languages', title: 'Top genres', durationMs: 7000, sr: `${d.list.map((l) => `${l.name} ${l.pct}%`).join(', ')}. ${d.line}`, render: ({ reduced }) => <Languages d={d} reduced={reduced} /> }));
  add(m.quiz, (d) => ({ id: 'quiz', title: 'Quick quiz', durationMs: 10000, sr: `${d.question} Options: ${d.options.map((o) => o.label).join(', ')}. Answer: ${d.reveal}`, render: ({ active, visit, reduced, pause }) => <Quiz d={d} active={active} visit={visit} reduced={reduced} pause={pause} /> }));
  add(m.top.repos.length ? m.top : null, (d) => ({ id: 'top-repos', title: 'Top 5 repos', durationMs: 10000, endLook: 'color', endBg: COLOR.top.bg, sr: `Your top repos by commits: ${topSr}. ${d.privateLine ?? ''}`, render: ({ reduced }) => <TopRepos d={d} reduced={reduced} flood={COLOR.top.bg} /> }));
  add(m.sprint, (d) => ({ id: 'sprint', title: 'The sprint', sr: `${d.line} ${d.months.map((x) => `${x.month}: ${x.label ?? 'a private repo'}`).join(', ')}. ${d.held ?? ''}`, render: ({ reduced }) => <Sprint d={d} reduced={reduced} /> }));
  add(m.albums, (d) => ({ id: 'albums', title: 'Top albums', sr: `${d.line} ${d.list.map((a) => `${a.title}, ${num(a.commits)} commits`).join('; ')}. ${d.shipped ?? ''}`, render: ({ reduced }) => <Albums d={d} reduced={reduced} /> }));
  add(m.eras, (d) => ({ id: 'eras', title: 'Your eras', durationMs: 10000, sr: `${d.eras.map((e) => `${e.name}: ${e.line ?? ''}`).join(' ')} ${d.selfLanes.map((l) => l.label).join('. ')} ${d.spotlightNote ?? ''}`, render: ({ reduced }) => <Eras d={d} reduced={reduced} /> }));
  add(m.speedruns, (d) => ({ id: 'speedruns', title: 'Speedruns', sr: `${d.line} ${d.list.map((x) => `${x.name}, ${x.event}, ${x.time}.`).join(' ')}`, render: ({ reduced }) => <Speedruns d={d} reduced={reduced} /> }));
  add(m.other, (d) => ({ id: 'other-github', title: 'The other GitHub', sr: `${d.line} This one: ${num(d.personal.commits)} commits, busiest day ${d.personal.busiest}, streak ${d.personal.streak}. Work: ${num(d.work.commits)} commits, busiest day ${d.work.busiest}, streak ${d.work.streak}.`, render: ({ reduced }) => <OtherGithub d={d} reduced={reduced} /> }));
  add(m.dayJob, (d) => ({ id: 'day-job', title: 'Day job', durationMs: 10000, sr: `${d.role}. ${d.lines.join(' ')}`, render: ({ reduced }) => <DayJob d={d} reduced={reduced} /> }));
  add(m.writing, (d) => ({ id: 'writing', title: 'Writing in public', durationMs: 9000, sr: `${d.substack ? `${d.substack.name}. ${d.substack.line ?? ''} ${d.substack.stats.map((x) => `${x.value} ${x.label}`).join(', ')}.` : ''} ${d.linkedin ? `${d.linkedin.line} ${d.linkedin.top.map((p, i) => `${i + 1}, ${p.label}, ${num(p.impressions)}`).join('; ')}.` : ''}`, render: ({ reduced }) => <Writing d={d} reduced={reduced} /> }));
  add(m.memorable, (d) => ({ id: 'memorable-days', title: 'Memorable days', durationMs: 10000, sr: d.list.map((x) => `${x.date}: ${x.title}. ${x.line ?? ''}`).join(' '), render: ({ reduced }) => <Memorable d={d} reduced={reduced} /> }));
  add(m.beyond, (d) => ({ id: 'beyond', title: 'Beyond the commits', durationMs: 10000, sr: d.list.map((c) => `${c.title}. ${c.line ?? ''} ${(c.facts ?? []).map((x) => `${x.value} ${x.label}`).join(', ')} ${c.note ?? ''}`).join(' '), render: ({ reduced }) => <Cards d={d} reduced={reduced} /> }));
  add(m.company, (d) => ({ id: 'company', title: 'Somewhere along the way', durationMs: 10000, sr: d.list.map((c) => `${c.title}. ${c.line ?? ''} ${(c.facts ?? []).map((x) => `${x.value} ${x.label}`).join(', ')} ${c.note ?? ''}`).join(' '), render: ({ reduced }) => <Cards d={d} reduced={reduced} /> }));
  add(m.research, (d) => ({ id: 'research', title: 'Research', durationMs: 11000, sr: `${d.published.map((x) => `${x.name}: ${x.line}`).join(' ')} ${d.cookingTitle}: ${d.cooking.join(' ')} ${d.cookingNote} ${d.also.join(' ')}`, render: ({ reduced }) => <Research d={d} reduced={reduced} /> }));
  add(m.offclock, (d) => ({ id: 'off-the-clock', title: 'To name a few', sr: `${d.headline} ${d.title}: ${d.items.join(', ')}. Passport stamps: ${d.places.map((p) => p.country).join(', ')}.`, render: ({ reduced }) => <OffClock d={d} reduced={reduced} /> }));
  add(m.bookshelf, (d) => ({ id: 'bookshelf', title: 'Bookshelf', durationMs: 10000, sr: `${d.totalLine ?? ''} ${d.line} ${d.books.map((b) => `${b.title} by ${b.author}`).join('; ')}. ${d.pages ?? ''} ${d.stack ?? ''}`, render: ({ reduced, pause }) => <Bookshelf d={d} reduced={reduced} pause={pause} /> }));
  add(m.photos, (d) => ({ id: 'photos', title: 'Through the lens', sr: d.list.map((p) => p.alt).join('. '), render: ({ reduced }) => <Photos d={d} reduced={reduced} /> }));
  add(m.club, (d) => ({ id: 'club', title: 'Your club', durationMs: 10000, look: 'color', palette: COLOR.club, sr: `${d.line} ${d.mine.name}. ${d.mine.line} ${d.mine.role}. Clubs: ${d.clubs.map((c) => `${c.name}, ${c.rule}`).join('; ')}.`, render: ({ reduced }) => <ClubMoment d={d} reduced={reduced} /> }));
  add(m.summary, (d) => ({ id: 'summary', title: 'Summary card', durationMs: 12000, sr: `Summary. ${d.rows.map((r) => `${r.label}: ${r.value}`).join('. ')}. Top repos: ${topSr}.`, render: ({ reduced }) => <Summary d={d} footer={m.footer} year={m.year} reduced={reduced} /> }));
  add(m.outro, (d) => ({ id: 'outro', title: 'Outro', durationMs: 10000, look: 'color', palette: COLOR.outro, sr: d.line, render: ({ reduced, restart }) => <OutroMoment d={d} footer={m.footer} reduced={reduced} restart={restart} /> }));

  return out
    .filter((x): x is Def => !!x && !disabled.includes(x.id))
    .map((x) => ({ look: 'paper', palette: PAPER, stamps: [], sources: [], ...x }));
}
