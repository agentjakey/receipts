// Shape of content/<year>.yaml and content/books.yaml. Loose on purpose: missing copy
// renders a visible marker, and an empty or missing section hides its slide.
export interface Linked { url?: string }
export interface Fact { value: string; label: string }
export interface Card extends Linked { title: string; line?: string; facts?: Fact[]; note?: string; source?: string }
export interface Club { id: string; name: string; metric: string; threshold: number; rule: string; line: string }
export interface Era { from: number; to: number; name: string; line?: string }
export interface Moment { date: string; title?: string; line?: string; data?: 'busiest_day'; source?: string }
export interface Photo { src: string; alt: string; caption?: string }

export interface Content {
  owner: { display_name: string; nickname?: string; handle: string; links: Record<string, string> };
  footer: string;
  copy: Record<string, Record<string, string | Record<string, string>>>;
  stamps?: Partial<Record<'github' | 'linkedin' | 'substack' | 'openlibrary' | 'self', string>>;
  clubs?: Club[];
  eras?: Era[];
  self_lanes?: { from: number; to: number; label: string; source: string }[];
  /** Optional note on the eras slide: the first month one album held `share` (default 0.1) of
   *  your commits. Copy lives at copy.eras.spotlight_note, with {{month}} and {{album}}. */
  eras_spotlight?: { album: string; share?: number };
  speedruns?: (Linked & { name: string; event: string; time: string; line?: string })[];
  work_github?: { label: string; commits: number; busiest_day_contributions: number; longest_streak_days: number; source: string };
  day_job?: { role: string; source: string; lines: string[] };
  memorable_days?: Moment[];
  beyond?: Card[];
  company?: Card[];
  research?: { published?: (Linked & { name: string; line: string })[]; cooking?: string[]; also?: string[]; source?: string };
  off_the_clock?: { headline?: string; items?: string[]; stamps?: { country: string }[]; source?: string };
  photos?: Photo[] | null;
  outro_links?: { label: string; key: string }[];
}
