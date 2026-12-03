import { daysBetween, weekStartMonday } from './time.ts';

export interface LinkedInPost {
  id: string;
  age: string;
  label: string;
  impressions: number;
  reactions: number;
  comments: number;
  reposts: number;
  kind: 'build' | 'announce' | 'writing' | 'cert';
  inWindow: boolean;
  repo?: string;
}

/** Approximate month from a LinkedIn relative age ("4w", "7mo") on the snapshot date. */
export function approxMonth(age: string, snapshot: string): number | null {
  const m = age.match(/^(\d+)(w|mo|d|h)$/);
  if (!m) return null;
  const n = Number(m[1]);
  const d = new Date(`${snapshot}T12:00:00Z`);
  if (m[2] === 'mo') d.setUTCMonth(d.getUTCMonth() - n);
  else if (m[2] === 'w') d.setUTCDate(d.getUTCDate() - 7 * n);
  else if (m[2] === 'd') d.setUTCDate(d.getUTCDate() - n);
  return d.getUTCMonth() + 1;
}

export function linkedinStats(posts: LinkedInPost[], snapshot: string) {
  const inWin = posts.filter((p) => p.inWindow);
  const sum = (k: 'impressions' | 'reactions' | 'comments' | 'reposts') => inWin.reduce((a, p) => a + p[k], 0);
  const byImp = [...inWin].sort((a, b) => b.impressions - a.impressions);
  const months = Array<number>(12).fill(0);
  for (const p of inWin) { const m = approxMonth(p.age, snapshot); if (m) months[m - 1]!++; }
  return {
    posts: inWin.length,
    impressions: sum('impressions'),
    reactions: sum('reactions'),
    comments: sum('comments'),
    reposts: sum('reposts'),
    top5: byImp.slice(0, 5).map((p) => ({ id: p.id, label: p.label, impressions: p.impressions })),
    topBuild: byImp.find((p) => p.kind === 'build') ?? null,
    approxByMonth: months,
  };
}

export interface SubstackPost { date: string; title: string; link: string; words: number; minutes: number | null }

export function substackStats(posts: SubstackPost[]) {
  const sorted = [...posts].sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [...new Set(sorted.map((p) => weekStartMonday(p.date)))].sort();
  let best = { weeks: 0, start: null as string | null, end: null as string | null };
  let run = 0, start: string | null = null;
  for (let i = 0; i < weeks.length; i++) {
    if (i > 0 && daysBetween(weeks[i - 1]!, weeks[i]!) === 7) run++;
    else { run = 1; start = weeks[i]!; }
    if (run > best.weeks) best = { weeks: run, start, end: weeks[i]! };
  }
  // Report the run by the actual first and last post dates inside it.
  const inRun = best.start ? sorted.filter((p) => weekStartMonday(p.date) >= best.start! && weekStartMonday(p.date) <= best.end!) : [];
  const withMinutes = sorted.filter((p) => p.minutes !== null);
  const longest = sorted.reduce<SubstackPost | null>((a, p) => (!a || p.words > a.words ? p : a), null);
  return {
    posts: sorted.length,
    launch: sorted[0]?.date ?? null,
    words: sorted.reduce((a, p) => a + p.words, 0),
    minutes: withMinutes.length === sorted.length ? withMinutes.reduce((a, p) => a + (p.minutes ?? 0), 0) : null,
    longest: longest && { title: longest.title, link: longest.link, minutes: longest.minutes, words: longest.words },
    streak: { weeks: best.weeks, first: inRun[0]?.date ?? null, last: inRun.at(-1)?.date ?? null },
  };
}
