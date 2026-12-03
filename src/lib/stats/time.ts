// Time helpers. All calendar math uses plain YYYY-MM-DD strings at UTC noon,
// so DST shifts and year boundaries can never skip or repeat a day.

export interface Zoned {
  date: string; // YYYY-MM-DD in the target zone
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  weekday: number; // 0 = Sunday
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function toZoned(iso: string, timeZone: string): Zoned {
  let f = fmtCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short',
    });
    fmtCache.set(timeZone, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(new Date(iso))) p[part.type] = part.value;
  const year = Number(p.year), month = Number(p.month), day = Number(p.day);
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    year, month, day,
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    weekday: WD[p.weekday ?? 'Sun'] ?? 0,
  };
}

const noon = (date: string) => new Date(`${date}T12:00:00Z`);

export function addDays(date: string, n: number): string {
  const d = noon(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return noon(date).getUTCDay();
}

/** Start (Sunday) of the week containing `date`, matching GitHub's calendar columns. */
export function weekStartSunday(date: string): string {
  return addDays(date, -weekdayOf(date));
}

/** Start (Monday) of the week containing `date`. */
export function weekStartMonday(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((noon(b).getTime() - noon(a).getTime()) / 86_400_000);
}

/** Local midnight at the start of year-month-day in `timeZone`, as a UTC ISO string. DST-aware. */
export function zonedMidnightIso(year: number, month: number, day: number, timeZone: string): string {
  const target = Date.UTC(year, month - 1, day);
  let t = target;
  // Two correction passes settle the offset even when it differs between guess and answer.
  for (let i = 0; i < 2; i++) {
    const z = toZoned(new Date(t).toISOString(), timeZone);
    const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute);
    t += target - asUtc;
  }
  return new Date(t).toISOString();
}

export const yearStartIso = (year: number, timeZone: string) => zonedMidnightIso(year, 1, 1, timeZone);

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
}
