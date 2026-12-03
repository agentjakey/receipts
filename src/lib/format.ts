// Formatting and template filling. Numbers are never rounded up: shares are
// floored to one decimal, counts are shown exactly.

const nf = new Intl.NumberFormat('en-US');
export const num = (n: number) => nf.format(n);

/** Floor to `d` decimals so a share is never overstated. */
export function pct(share: number | null, d = 1): string {
  if (share === null || !Number.isFinite(share)) return 'n/a';
  const f = 10 ** d;
  return (Math.floor(share * 100 * f) / f).toFixed(d).replace(/\.0$/, '');
}

/** Floor to `d` decimals. */
export const floorTo = (n: number, d = 1) => {
  const f = 10 ** d;
  return (Math.floor(n * f) / f).toFixed(d).replace(/\.0$/, '');
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m: number) => MONTHS[m - 1] ?? '';
export const monthShort = (m: number) => monthName(m).slice(0, 3);

/** "2026-04-30" -> "April 30" */
export function dayLabel(date: string): string {
  const [, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${monthName(m)} ${d}`;
}

export function hourLabel(h: number | null): string {
  if (h === null) return 'n/a';
  if (h === 0) return 'midnight';
  if (h === 12) return 'noon';
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

export type Vars = Record<string, string | number | null | undefined>;

/** Fill {{name}} placeholders. Missing values render as an obvious marker, never silently. */
export function fill(template: string, vars: Vars): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k: string) => {
    const v = vars[k];
    return v === null || v === undefined ? `[${k}?]` : typeof v === 'number' ? num(v) : v;
  });
}
