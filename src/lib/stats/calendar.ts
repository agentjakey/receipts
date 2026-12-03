import { addDays, weekStartSunday, weekdayOf } from './time.ts';

export interface Day { date: string; count: number }

export interface Run { length: number; start: string | null; end: string | null }

export interface CalendarStats {
  total: number;
  days: number;
  activeDays: number;
  perDay: number;
  longestStreak: Run;
  currentStreak: number;
  longestGap: Run;
  busiestDay: Day | null;
  busiestWeek: { start: string; count: number } | null;
  busiestMonth: { month: number; count: number } | null;
  byMonth: number[]; // index 0 = January
  weekendShare: number | null;
}

/** Fill gaps so every date between first and last is present (count 0). */
export function densify(days: Day[]): Day[] {
  if (days.length === 0) return [];
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const map = new Map(sorted.map((d) => [d.date, d.count]));
  const out: Day[] = [];
  for (let d = sorted[0]!.date; d <= sorted.at(-1)!.date; d = addDays(d, 1)) out.push({ date: d, count: map.get(d) ?? 0 });
  return out;
}

function longestRun(days: Day[], pred: (d: Day) => boolean): Run {
  let best: Run = { length: 0, start: null, end: null };
  let len = 0, start: string | null = null, prev: string | null = null;
  for (const d of days) {
    const contiguous = prev !== null && addDays(prev, 1) === d.date;
    if (pred(d)) {
      if (len > 0 && contiguous) len++;
      else { len = 1; start = d.date; }
      if (len > best.length) best = { length: len, start, end: d.date };
    } else len = 0;
    prev = d.date;
  }
  return best;
}

export function calendarStats(input: Day[]): CalendarStats {
  const days = densify(input);
  const total = days.reduce((a, d) => a + d.count, 0);
  const active = days.filter((d) => d.count > 0);
  const byMonth = Array<number>(12).fill(0);
  for (const d of days) byMonth[Number(d.date.slice(5, 7)) - 1]! += d.count;

  const weeks = new Map<string, number>();
  for (const d of days) { const w = weekStartSunday(d.date); weeks.set(w, (weeks.get(w) ?? 0) + d.count); }
  let busiestWeek: CalendarStats['busiestWeek'] = null;
  for (const [start, count] of weeks) if (count > 0 && (!busiestWeek || count > busiestWeek.count)) busiestWeek = { start, count };

  let busiestDay: Day | null = null;
  for (const d of days) if (d.count > 0 && (!busiestDay || d.count > busiestDay.count)) busiestDay = d;

  let busiestMonth: CalendarStats['busiestMonth'] = null;
  byMonth.forEach((count, i) => { if (count > 0 && (!busiestMonth || count > busiestMonth.count)) busiestMonth = { month: i + 1, count }; });

  let currentStreak = 0;
  for (let i = days.length - 1; i >= 0 && days[i]!.count > 0; i--) currentStreak++;

  const weekend = days.filter((d) => { const w = weekdayOf(d.date); return w === 0 || w === 6; }).reduce((a, d) => a + d.count, 0);

  return {
    total,
    days: days.length,
    activeDays: active.length,
    perDay: days.length ? total / days.length : 0,
    longestStreak: longestRun(days, (d) => d.count > 0),
    currentStreak,
    longestGap: longestRun(days, (d) => d.count === 0),
    busiestDay,
    busiestWeek,
    busiestMonth,
    byMonth,
    weekendShare: total ? weekend / total : null,
  };
}
