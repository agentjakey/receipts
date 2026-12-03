import { memo, useMemo, type ReactNode } from 'react';
import type { CoverStyle } from '../lib/cover.ts';
import { num } from '../lib/format.ts';
import { useCountUp } from '../player/hooks.ts';
import type { PublicRepoRef } from '../data/schema.ts';

/** Staggered reveal as a plain CSS animation (no JS per element, composited).
 *  Reduced motion: a short fade with no delay (see .rv in styles.css). */
export function Reveal({ i = 0, reduced, children, className, y = 14 }: { i?: number; reduced: boolean; children: ReactNode; className?: string; y?: number }) {
  return (
    <div className={`rv${reduced ? ' rv-reduced' : ''}${className ? ` ${className}` : ''}`} style={{ ['--i' as string]: i, ['--y' as string]: `${y}px` }}>
      {children}
    </div>
  );
}

/** The counting number lives in its own component so each frame re-renders one text node, not the slide. */
export function CountUp({ target, active, reduced }: { target: number; active: boolean; reduced: boolean }) {
  return <>{num(useCountUp(target, active, reduced))}</>;
}

/** Font size (cqw) that keeps a big number inside the stage width whatever its length. */
export const fitCqw = (text: string, max: number, budget: number) => Math.min(max, budget / Math.max(1, text.length));

/** One bar per day as a single path, height by sqrt(count). Revealed left to right with a transform. */
export const DailyStrip = memo(function DailyStrip({ days, reduced, color = 'currentColor', height = 70, gap = 0.28, mark }: { days: [string, number][]; reduced: boolean; color?: string; height?: number | string; gap?: number; mark?: string | null }) {
  const { d, zero, markX } = useMemo(() => {
    const max = Math.max(1, ...days.map((x) => x[1]));
    let d = '', zero = '', markX: number | null = null;
    days.forEach(([date, n], i) => {
      const x = (i + gap / 2).toFixed(2), w = (1 - gap).toFixed(2);
      if (date === mark) markX = i + 0.5;
      if (n === 0) zero += `M${x} 98.5h${w}v1.5h-${w}z`;
      else { const h = 6 + 94 * Math.sqrt(n / max); d += `M${x} ${(100 - h).toFixed(2)}h${w}V100h-${w}z`; }
    });
    return { d, zero, markX };
  }, [days, gap, mark]);
  return (
    <div style={{ position: 'relative', height, overflow: 'hidden' }} aria-hidden="true">
      <svg viewBox={`0 0 ${days.length} 100`} preserveAspectRatio="none" width="100%" height={height}>
        <path d={zero} fill={color} opacity={0.3} />
        <path d={d} fill={color} />
      </svg>
      {markX !== null && <span style={{ position: 'absolute', top: 0, bottom: 0, left: `${(markX / days.length) * 100}%`, width: 0, borderLeft: '1.5px dashed var(--accent)' }} />}
      {!reduced && <div className="anim-wipe" style={{ position: 'absolute', inset: 0, background: 'var(--bg)', transformOrigin: 'right center' }} />}
    </div>
  );
});

export const Cover = memo(function Cover({ repo, style, size }: { repo: PublicRepoRef; style: CoverStyle; size: string }) {
  // Static same-origin file rendered at build time by scripts/covers.ts. An <img> also keeps
  // the cover's many SVG nodes out of the page's layout tree (cheaper slide mounts).
  const src = `${import.meta.env.BASE_URL}covers/${repo.id}-${style}.png`;
  return <img src={src} alt="" aria-hidden="true" decoding="async" draggable={false} style={{ display: 'block', width: size, height: size, flex: 'none' }} />;
});

/** "#4 is classified." filled from whichever ranks are redacted. */
export function classifiedLine(one: string, many: string, repos: PublicRepoRef[]): string | null {
  const ranks = repos.map((r, i) => (r.redacted ? i + 1 : 0)).filter(Boolean);
  if (!ranks.length) return null;
  return (ranks.length > 1 ? many : one).replace('{{rank}}', ranks.join(' and #'));
}
