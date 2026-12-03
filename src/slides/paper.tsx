// Field notes: the base look for the whole story. Paper, ink, contact-sheet frames,
// ticket stubs, redaction bars and one red rubber stamp. Color is saved for moments.tsx.
import { motion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hash, rng } from '../lib/cover.ts';
import { monthShort, num } from '../lib/format.ts';
import type { Model } from './model.ts';
import { Cover, Reveal, classifiedLine } from './shared.tsx';

export const PAPER = { bg: '#eeeae0', ink: '#151515', accent: '#b3241a' };

type P = { reduced: boolean };
type NN<T> = NonNullable<T>;

/** The source stamp system: every number slide carries one or two, matching ?debug=1. */
export function Stamps({ stamps, reduced, delay = 1.1 }: { stamps: string[]; reduced: boolean; delay?: number }) {
  if (!stamps.length) return null;
  return (
    <div className="fn-stamps" aria-label={`Sources: ${stamps.join(', ')}`}>
      {stamps.map((s, i) => (
        <span key={s} className={`fn-stamp fn-stamp-hit${reduced ? ' rv-reduced' : ''}`} style={{ ['--rot' as string]: `${i % 2 ? 3 : -5}deg`, ['--d' as string]: `${delay + i * 0.18}s` }}>{s}</span>
      ))}
    </div>
  );
}

/** Shared page frame: ruled label on top, content, stamps at the foot. */
export function Page({ label, title, stamps, reduced, children }: P & { label?: string; title: string; stamps: string[]; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <Reveal reduced={reduced} className="fn-label wr-kicker"><span>{label ?? 'Field note'}</span><span>{title}</span></Reveal>
      <div className="mt-[5cqw] flex min-h-0 flex-1 flex-col">{children}</div>
      <Stamps stamps={stamps} reduced={reduced} />
    </div>
  );
}

const Lede = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <p className={`fn-lede ${className}`}>{children}</p>
);

// ---------------------------------------------------------------- 1 intro
export function Intro({ m, reduced }: P & { m: Model }) {
  return (
    <div className="flex h-full flex-col">
      <Reveal reduced={reduced} className="fn-label wr-kicker"><span>{m.intro.kicker}</span><span>{m.name}</span></Reveal>
      <div className="flex flex-1 flex-col justify-center">
        <Reveal i={1} reduced={reduced}><h1 className="fn-big text-[25cqw]">{m.intro.title}</h1></Reveal>
        <Reveal i={2} reduced={reduced}><p className="mt-[5cqw] text-[8cqw] font-bold leading-[1.05]" style={{ fontVariationSettings: '"wdth" 80' }}>{m.intro.line}</p></Reveal>
      </div>
      <Reveal i={4} reduced={reduced}><span className="fn-stamp fn-stamp-lg">{m.intro.cta}</span></Reveal>
    </div>
  );
}

// ---------------------------------------------------------------- 2 where it started
export function WhereItStarted({ d, reduced }: P & { d: NN<Model['start']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      {d.before && (
        <Reveal i={1} reduced={reduced} className="fn-card fn-card-faded mb-[5cqw]" y={18}>
          <div className="wr-kicker">{d.beforeLabel}</div>
          <p className="mt-[2cqw] text-[7cqw] font-bold leading-[1.05]">{d.before}</p>
          <p className="wr-mono mt-[2cqw] text-[3.2cqw]">{d.beforeNote}</p>
        </Reveal>
      )}
      <Reveal i={3} reduced={reduced} className="fn-card" y={18}>
        <div className="wr-kicker">{d.afterLabel}</div>
        <p className="mt-[2cqw] text-[7cqw] font-bold leading-[1.08]">{d.after}</p>
        {d.quiet && <p className="wr-mono mt-[2cqw] text-[3.2cqw]">{d.quiet}</p>}
      </Reveal>
      <Reveal i={6} reduced={reduced} className="mt-auto pt-[6cqw]"><p className="fn-big text-[13cqw]">{d.kicker}</p></Reveal>
    </Page>
  );
}

// ---------------------------------------------------------------- 5 coding clock
const ClockGrid = memo(function ClockGrid({ grid, peak }: { grid: number[][]; peak: number | null }) {
  const paths = useMemo(() => {
    const max = Math.max(1, ...grid.flat());
    const p = ['', '', '', '', ''];
    grid.forEach((row, y) => row.forEach((n, x) => {
      const l = n === 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 3.999));
      p[l] += `M${x + 0.08} ${y + 0.08}h0.84v0.84h-0.84z`;
    }));
    return p;
  }, [grid]);
  const op = [0.1, 0.32, 0.55, 0.78, 1];
  return (
    <svg viewBox="0 0 24 7" width="100%" aria-hidden="true" style={{ display: 'block' }}>
      {peak !== null && <rect x={peak - 0.04} y="-0.1" width="1.08" height="7.2" fill="none" stroke="var(--accent)" strokeWidth="0.12" />}
      {paths.map((d, i) => <path key={i} d={d} fill="var(--ink)" opacity={op[i]} />)}
    </svg>
  );
});
export function Clock({ d, reduced }: P & { d: NN<Model['clock']> }) {
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced} className="fn-frame p-[3cqw]">
        <div className="flex gap-[1.5cqw]">
          <div className="wr-mono flex flex-col justify-around text-[2.4cqw] leading-none">{days.map((x, i) => <span key={i}>{x}</span>)}</div>
          <div className="min-w-0 flex-1"><ClockGrid grid={d.grid} peak={d.peakHour} /></div>
        </div>
        <div className="wr-mono mt-2 flex justify-between pl-[3.5cqw] text-[2.4cqw]"><span>12a</span><span>6a</span><span>noon</span><span>6p</span><span>11p</span></div>
      </Reveal>
      <Reveal i={3} reduced={reduced} className="mt-[6cqw]"><Lede>{d.line}</Lede></Reveal>
      {d.median && <Reveal i={4} reduced={reduced} className="mt-[4cqw]"><p className="fn-note">{d.median}</p></Reveal>}
      <Reveal i={5} reduced={reduced} className="mt-auto pt-[4cqw]">
        <p className="fn-caption">{d.coverage}</p>
        {d.note && <p className="fn-caption mt-[2cqw] font-bold">{d.note}</p>}
      </Reveal>
    </Page>
  );
}

// ---------------------------------------------------------------- 6 languages
export function Languages({ d, reduced }: P & { d: NN<Model['languages']> }) {
  const max = d.list[0]!.share;
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <ol className="flex flex-col gap-[4cqw]">
        {d.list.map((l, i) => (
          <Reveal key={l.name} i={i + 1} reduced={reduced}>
            <li>
              <div className="flex items-baseline justify-between gap-2">
                <span className={`${i === 0 ? 'text-[9cqw]' : 'text-[6cqw]'} font-black leading-none`} style={{ fontVariationSettings: '"wdth" 70' }}>{l.name}</span>
                <span className="wr-mono text-[3.6cqw] font-bold">{l.pct}%</span>
              </div>
              <div className="fn-bar mt-[1.5cqw]"><span style={{ transform: `scaleX(${l.share / max})` }} /></div>
            </li>
          </Reveal>
        ))}
      </ol>
      <Reveal i={7} reduced={reduced} className="mt-[10cqw]"><Lede>{d.line}</Lede></Reveal>
    </Page>
  );
}

// ---------------------------------------------------------------- 7 quiz
export function Quiz({ d, active, visit, reduced, pause }: P & { d: NN<Model['quiz']>; active: boolean; visit: number; pause: () => void }) {
  // State is tagged with the visit it belongs to, so coming back to the slide starts fresh.
  const [picked, setPicked] = useState<{ visit: number; id: string } | null>(null);
  const [autoVisit, setAutoVisit] = useState(-2);
  useEffect(() => { if (!active) return; const t = setTimeout(() => setAutoVisit(visit), 5200); return () => clearTimeout(t); }, [active, visit]);
  const pick = picked?.visit === visit ? picked.id : null;
  const shown = active && (pick !== null || autoVisit === visit);
  return (
    <Page title={d.title} stamps={shown ? d.stamps : []} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><p className="text-[8.4cqw] font-black leading-[1.02]" style={{ fontVariationSettings: '"wdth" 75' }}>{d.question}</p></Reveal>
      <Reveal i={2} reduced={reduced}><p className="wr-mono mt-[2cqw] text-[3.2cqw]">{d.hint}</p></Reveal>
      <div className="mt-[5cqw] flex flex-col gap-[2.6cqw]" role="group" aria-label={d.question}>
        {d.options.map((o, i) => {
          const right = o.id === d.answerId;
          const state = !shown ? '' : right ? 'is-right' : pick === o.id ? 'is-wrong' : 'is-out';
          return (
            <Reveal key={o.id} i={i + 3} reduced={reduced}>
              <button type="button" className={`fn-option ${state}`} disabled={shown} aria-pressed={pick === o.id} onClick={() => { pause(); setPicked({ visit, id: o.id }); }}>
                <span className="wr-mono text-[3cqw]">{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{o.label}</span>
              </button>
            </Reveal>
          );
        })}
      </div>
      <div className="mt-auto pt-[4cqw]" aria-live="polite">
        {shown && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            {pick !== null && <p className="wr-kicker">{pick === d.answerId ? d.right : d.wrong}</p>}
            <p className="mt-[1.5cqw] text-[7cqw] font-black leading-[1.02]" style={{ fontVariationSettings: '"wdth" 75' }}>{d.reveal}</p>
          </motion.div>
        )}
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- 8 top repos: contact sheet that floods into the #1 reveal
export function TopRepos({ d, reduced, flood }: P & { d: Model['top']; flood: string }) {
  const [one, ...rest] = d.repos;
  const classified = classifiedLine(d.classified, d.classifiedMany, d.repos);
  const at = 1.9; // seconds: the rest of the sheet first, then #1
  return (
    <div className="relative flex h-full flex-col">
      <div className={`fn-flood-local ${reduced ? 'anim-fade' : 'anim-flood'}`} aria-hidden="true" style={{ background: flood, ['--d' as string]: `${at}s` }} />
      <div className="relative flex h-full flex-col">
        <Reveal reduced={reduced} className="fn-label wr-kicker"><span>Contact sheet</span><span>{d.kicker}</span></Reveal>
        {one && (
          <div className="mt-[5cqw] flex items-center gap-[4cqw]">
            <div className={reduced ? 'anim-fade' : 'anim-pop'} style={{ ['--d' as string]: `${reduced ? 0 : at + 0.35}s`, rotate: '-3deg' }}>
              {one.redacted ? <span className="fn-redact block" style={{ width: '30cqw', height: '30cqw' }} /> : <Cover repo={one} style="color" size="30cqw" />}
            </div>
            <div className="anim-fade min-w-0 flex-1" style={{ ['--d' as string]: `${reduced ? 0 : at + 0.5}s` }}>
              <div className="wr-kicker">{d.numberOne}</div>
              <div className="text-[11cqw] font-black uppercase leading-[0.88] [overflow-wrap:anywhere]" style={{ fontVariationSettings: '"wdth" 66' }}>{one.redacted ? '[redacted]' : one.label}</div>
              <div className="wr-mono mt-[2cqw] text-[3.3cqw] font-semibold">{d.numberOneLine}</div>
            </div>
          </div>
        )}
        <ol className="mt-[6cqw] flex flex-1 flex-col justify-evenly gap-[2cqw]" start={2}>
          {rest.map((r, i) => (
            <Reveal key={r.id} i={i + 1} reduced={reduced} y={18}>
              <li className="fn-frame flex items-stretch">
                <div className="fn-sprockets" aria-hidden="true" />
                <div className="relative m-[1.6cqw]">
                  {r.redacted ? (
                    <span className="grid place-items-center bg-[var(--ink)]" style={{ width: '15cqw', height: '15cqw' }} aria-hidden="true">
                      <span className="fn-stamp" style={{ fontSize: '1.9cqw', padding: '2px 3px', background: 'var(--ink)', color: '#ff6a5c', borderColor: '#ff6a5c' }}>Classified</span>
                    </span>
                  ) : <Cover repo={r} style="ink" size="15cqw" />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-center py-[1cqw] pr-[2cqw]">
                  <div className="wr-mono text-[2.5cqw]">FRAME {String(i + 2).padStart(2, '0')}A</div>
                  {r.redacted
                    ? <div className="my-[0.8cqw]"><span className="fn-redact" style={{ width: '36cqw', height: '5cqw' }} /><span className="sr-only">Redacted private repo</span></div>
                    : <div className="text-[5.4cqw] font-black leading-[1.02] [overflow-wrap:anywhere]" style={{ fontVariationSettings: `"wdth" ${(r.label ?? '').length > 14 ? 62 : 75}` }}>{r.label}</div>}
                  <div className="wr-mono text-[3cqw]">{num(r.commits)} {d.unit}</div>
                </div>
              </li>
            </Reveal>
          ))}
        </ol>
        {classified && <Reveal i={7} reduced={reduced} className="mt-[3cqw]"><p className="text-[7cqw] font-black" style={{ fontVariationSettings: '"wdth" 70' }}>{classified}</p></Reveal>}
        {d.privateLine && <Reveal i={8} reduced={reduced} className="mt-[1.2cqw]"><p className="text-[3.8cqw] font-bold leading-[1.2]">{d.privateLine}</p></Reveal>}
        <Stamps stamps={d.stamps} reduced={reduced} delay={at + 0.9} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 9 sprint
export function Sprint({ d, reduced }: P & { d: NN<Model['sprint']> }) {
  const max = Math.max(1, ...d.months.map((m) => m.commits));
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><Lede>{d.line}</Lede></Reveal>
      <ol className="mt-[4cqw] flex flex-1 flex-col justify-between">
        {d.months.map((m, i) => (
          <Reveal key={m.month} i={1 + i * 0.35} reduced={reduced}>
            <li className="fn-sprint-row">
              <span className="wr-mono text-[3cqw] font-bold">{monthShort(m.month)}</span>
              <span className="min-w-0">
                {m.label
                  ? <span className="block truncate text-[4cqw] font-bold leading-tight" style={{ fontVariationSettings: '"wdth" 70' }}>{m.label}</span>
                  : <span className="flex items-center gap-2"><span className="fn-redact" style={{ width: '22cqw', height: '3.4cqw' }} /><span className="wr-mono text-[2.6cqw] uppercase">{d.redacted}</span></span>}
                <span className="fn-bar fn-bar-thin mt-[0.8cqw]"><span style={{ transform: `scaleX(${m.commits / max})` }} /></span>
              </span>
              <span className="wr-mono text-right text-[2.8cqw]">{num(m.commits)}</span>
            </li>
          </Reveal>
        ))}
      </ol>
      {d.held && <Reveal i={6} reduced={reduced} className="mt-[3cqw]"><p className="fn-note">{d.held}</p></Reveal>}
    </Page>
  );
}

// ---------------------------------------------------------------- 11 albums
export function Albums({ d, reduced }: P & { d: NN<Model['albums']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><p className="fn-note">{d.line}</p></Reveal>
      <ol className="mt-[4cqw] grid grid-cols-3 content-start gap-x-[3cqw] gap-y-[4cqw]">
        {d.list.map((a, i) => (
          <Reveal key={a.id} i={i + 2} reduced={reduced}>
            <li className="fn-sleeve">
              <img src={`${import.meta.env.BASE_URL}covers/album-${a.id}-ink.png`} alt="" aria-hidden="true" draggable={false} className="block aspect-square w-full" />
              <div className="mt-[1.5cqw] text-[3.6cqw] font-black leading-[1.02]" style={{ fontVariationSettings: '"wdth" 66' }}>{a.title}</div>
              <div className="wr-mono mt-[0.6cqw] text-[2.5cqw] leading-tight">{num(a.commits)} commits<br />{a.repos}</div>
            </li>
          </Reveal>
        ))}
      </ol>
      {d.shipped && <Reveal i={9} reduced={reduced} className="mt-[3cqw]"><p className="fn-note">{d.shipped}</p></Reveal>}
    </Page>
  );
}

// ---------------------------------------------------------------- 12 eras: lanes on one timeline
export function Eras({ d, reduced }: P & { d: NN<Model['eras']> }) {
  const row = (m: number) => ({ gridRow: `${m} / ${m + 1}` });
  const span = (a: number, b: number) => ({ gridRow: `${a} / ${b + 1}` });
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced} className="fn-eras flex-1">
        {Array.from({ length: 12 }, (_, i) => <span key={i} className="wr-mono fn-era-month" style={row(i + 1)}>{monthShort(i + 1)}</span>)}
        {d.eras.map((e, i) => <span key={`l${i}`} className="fn-lane fn-lane-data" style={{ ...span(e.from, e.to), gridColumn: 2 }} />)}
        {d.selfLanes.map((l, i) => <span key={`s${i}`} className="fn-lane fn-lane-self" style={{ ...span(l.from, l.to), gridColumn: 3 }} />)}
        {d.writingLane && <span className="fn-lane fn-lane-write" style={{ ...span(d.writingLane.from, d.writingLane.to), gridColumn: 4 }} />}
        {d.eras.map((e, i) => (
          <div key={`t${i}`} className="fn-era-text" style={span(e.from, e.to)}>
            <div className="text-[5.6cqw] font-black leading-none" style={{ fontVariationSettings: '"wdth" 68' }}>{e.name}</div>
            {e.line && <div className="mt-[1cqw] text-[3.3cqw] leading-[1.2]">{e.line}</div>}
          </div>
        ))}
      </Reveal>
      <Reveal i={4} reduced={reduced} className="wr-mono mt-[3cqw] flex flex-col gap-[1.2cqw] text-[2.7cqw]">
        <span className="flex items-center gap-2"><i className="fn-key fn-lane-data" />{d.dataLane}</span>
        {d.selfLanes.map((l) => <span key={l.label} className="flex items-center gap-2"><i className="fn-key fn-lane-self" />{d.selfLane}: {l.label}</span>)}
        {d.writingLane && <span className="flex items-center gap-2"><i className="fn-key fn-lane-write" />{d.writingLane.label}</span>}
      </Reveal>
      {d.spotlightNote && <Reveal i={5} reduced={reduced} className="mt-[3cqw]"><p className="fn-note">{d.spotlightNote}</p></Reveal>}
    </Page>
  );
}

// ---------------------------------------------------------------- 13 speedruns
export function Speedruns({ d, reduced }: P & { d: NN<Model['speedruns']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><Lede>{d.line}</Lede></Reveal>
      <ol className="mt-[5cqw] flex flex-1 flex-col justify-evenly gap-[3cqw]">
        {d.list.map((x, i) => (
          <Reveal key={x.name} i={i + 2} reduced={reduced} y={18}>
            <li className="fn-stub">
              <div className="fn-stub-side wr-mono"><span>{x.time}</span></div>
              <div className="min-w-0 flex-1 p-[3cqw]">
                <div className="wr-mono text-[2.7cqw] uppercase">{x.event}</div>
                <div className="text-[6.4cqw] font-black leading-none" style={{ fontVariationSettings: '"wdth" 70' }}>
                  {x.url ? <a href={x.url} target="_blank" rel="noreferrer" className="fn-link">{x.name}</a> : x.name}
                </div>
                {x.line && <div className="mt-[1.2cqw] text-[3.4cqw] leading-[1.2]">{x.line}</div>}
              </div>
            </li>
          </Reveal>
        ))}
      </ol>
    </Page>
  );
}

// ---------------------------------------------------------------- 14 the other GitHub
export function OtherGithub({ d, reduced }: P & { d: NN<Model['other']> }) {
  const rows: [string, number, number][] = [[d.labels.commits, d.personal.commits, d.work.commits], [d.labels.busiest, d.personal.busiest, d.work.busiest], [d.labels.streak, d.personal.streak, d.work.streak]];
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><Lede>{d.line}</Lede></Reveal>
      <div className="mt-[6cqw] flex flex-1 flex-col">
        <div className="fn-split-row"><div className="wr-kicker">{d.labels.personal}</div><div className="wr-kicker">{d.labels.work}</div></div>
        {rows.map(([label, a, b], i) => (
          <Reveal key={label} i={i + 2} reduced={reduced} className="fn-split-row flex-1">
            <div className="fn-split-cell"><div className="fn-num">{num(a)}</div><div className="wr-mono text-[2.8cqw]">{label}</div></div>
            <div className="fn-split-cell fn-split-work"><div className="fn-num">{num(b)}</div><div className="wr-mono text-[2.8cqw]">{label}</div></div>
          </Reveal>
        ))}
      </div>
    </Page>
  );
}
export function DayJob({ d, reduced }: P & { d: NN<Model['dayJob']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><p className="text-[7.4cqw] font-black leading-[1]" style={{ fontVariationSettings: '"wdth" 72' }}>{d.role}</p></Reveal>
      <ul className="mt-[5cqw] flex flex-col gap-[3.6cqw]">
        {d.lines.map((l, i) => <Reveal key={i} i={i + 2} reduced={reduced}><li className="fn-bullet">{l}</li></Reveal>)}
      </ul>
    </Page>
  );
}

// ---------------------------------------------------------------- 15 writing in public
export function Writing({ d, reduced }: P & { d: NN<Model['writing']> }) {
  const sub = d.substack, li = d.linkedin;
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      {sub && (
        <>
          <Reveal i={1} reduced={reduced} className="flex items-baseline justify-between gap-3 border-y-[3px] border-double border-[var(--ink)] py-[1.4cqw]">
            <a className="fn-big text-[10cqw]" href={sub.url} target="_blank" rel="noopener noreferrer">{sub.name}</a>
          </Reveal>
          {sub.line && <Reveal i={2} reduced={reduced} className="mt-[3cqw]"><p className="text-[4.4cqw] font-bold leading-[1.15]">{sub.line}</p></Reveal>}
          <Reveal i={3} reduced={reduced} className="mt-[3cqw] grid grid-cols-3 gap-[2cqw]">
            {sub.stats.map((x) => <div key={x.label} className="fn-frame p-[2cqw]"><div className="fn-num text-[7cqw]">{x.value}</div><div className="wr-mono text-[2.5cqw] leading-tight">{x.label}</div></div>)}
          </Reveal>
        </>
      )}
      {li && (
        <>
          <Reveal i={5} reduced={reduced} className={sub ? 'mt-[6cqw]' : ''}><p className="text-[4.4cqw] font-bold leading-[1.15]">{li.line}</p></Reveal>
          <ol className="mt-[3cqw] flex flex-col gap-[2cqw]">
            {li.top.map((p, i) => (
              <Reveal key={p.id} i={6 + i} reduced={reduced}>
                <li className="flex items-baseline gap-[2.5cqw] border-b border-dashed border-[color-mix(in_srgb,var(--ink)_45%,transparent)] pb-[1.4cqw]">
                  <span className="wr-mono text-[3cqw]">{i + 1}</span>
                  <span className="min-w-0 flex-1 text-[4.4cqw] font-bold leading-[1.1]" style={{ fontVariationSettings: '"wdth" 75' }}>{p.label}</span>
                  <span className="wr-mono text-[3.2cqw] font-bold">{num(p.impressions)}</span>
                </li>
              </Reveal>
            ))}
          </ol>
          <div className="wr-mono mt-[1cqw] text-right text-[2.6cqw]">{li.unit}</div>
        </>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- 17 memorable days
export function Memorable({ d, reduced }: P & { d: NN<Model['memorable']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <ol className="flex flex-1 flex-col justify-evenly gap-[2cqw]">
        {d.list.map((x, i) => (
          <Reveal key={x.title} i={i + 1} reduced={reduced} y={16}>
            <li className="fn-stub">
              <div className="fn-stub-side wr-mono"><span>{x.date}</span></div>
              <div className="min-w-0 flex-1 px-[3cqw] py-[2cqw]">
                <div className="text-[4.4cqw] font-black leading-[1.05]" style={{ fontVariationSettings: '"wdth" 72' }}>{x.title}</div>
                {x.line && <div className="mt-[0.8cqw] text-[3.2cqw] leading-[1.2]">{x.line}</div>}
              </div>
            </li>
          </Reveal>
        ))}
      </ol>
    </Page>
  );
}

// ---------------------------------------------------------------- 18-19 cards
export function Cards({ d, reduced }: P & { d: NN<Model['beyond']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <div className="flex flex-1 flex-col justify-evenly gap-[3cqw]">
        {d.list.map((c, i) => (
          <Reveal key={c.title} i={i + 1} reduced={reduced} className="fn-card">
            <div className="text-[5.6cqw] font-black leading-none" style={{ fontVariationSettings: '"wdth" 70' }}>
              {c.url ? <a href={c.url} target="_blank" rel="noreferrer" className="fn-link">{c.title}</a> : c.title}
            </div>
            {c.line && <p className="mt-[1.6cqw] text-[3.5cqw] leading-[1.25]">{c.line}</p>}
            {c.facts && c.facts.length > 0 && (
              <dl className="mt-[2.4cqw] grid grid-cols-2 gap-[2cqw]">
                {c.facts.map((x) => <div key={x.label}><dt className="fn-num text-[6.4cqw]">{x.value}</dt><dd className="wr-mono text-[2.6cqw] leading-tight">{x.label}</dd></div>)}
              </dl>
            )}
            {c.note && <p className="wr-mono mt-[2cqw] text-[2.9cqw]">{c.note}</p>}
          </Reveal>
        ))}
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- 20 research + still cooking
export function Research({ d, reduced }: P & { d: NN<Model['research']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <ul className="flex flex-col gap-[3cqw]">
        {d.published.map((x, i) => (
          <Reveal key={x.name} i={i + 1} reduced={reduced}>
            <li>
              <div className="text-[5.2cqw] font-black leading-none" style={{ fontVariationSettings: '"wdth" 70' }}>{x.url ? <a href={x.url} target="_blank" rel="noreferrer" className="fn-link">{x.name}</a> : x.name}</div>
              <p className="mt-[1cqw] text-[3.4cqw] leading-[1.22]">{x.line}</p>
            </li>
          </Reveal>
        ))}
      </ul>
      {d.cooking.length > 0 && (
        <Reveal i={4} reduced={reduced} className="fn-card relative mt-[4cqw]">
          <div className="flex items-center justify-between gap-2"><span className="wr-kicker">{d.cookingTitle}</span><span className="fn-stamp" style={{ fontSize: '2.4cqw', padding: '3px 6px' }}>{d.cookingNote}</span></div>
          <ul className="mt-[2cqw] flex flex-col gap-[1.8cqw]">{d.cooking.map((q) => <li key={q} className="fn-bullet text-[3.4cqw]">{q}</li>)}</ul>
        </Reveal>
      )}
      {d.also.length > 0 && (
        <Reveal i={6} reduced={reduced} className="mt-[4cqw]">
          <div className="wr-kicker">{d.alsoTitle}</div>
          <ul className="wr-mono mt-[1.4cqw] flex flex-col gap-[1cqw] text-[2.8cqw] leading-[1.3]">{d.also.map((x) => <li key={x}>{x}</li>)}</ul>
        </Reveal>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- 21 to name a few
// Stickers and stamps, seeded by their own text so the layout is identical on every load
// and in the share card. They drop in one by one (scale, rotate, opacity only).
type Sticker = { kind: 'label' | 'stamp'; text: string };
const STICKER_STYLES = ['s-tape', 's-box', 's-circle', 's-ink', 's-under'] as const;
export function stickerLayout(items: string[], places: { country: string }[]) {
  const list: Sticker[] = items.map((text) => ({ kind: 'label', text }));
  // Passport stamps go in at seeded spots, spread through the list.
  places.forEach((p, i) => {
    const span = list.length / Math.max(1, places.length);
    const slot = Math.min(list.length, Math.floor(i * span + ((hash(p.country) % 1000) / 1000) * span) + 1 + i);
    list.splice(slot, 0, { kind: 'stamp', text: p.country });
  });
  return list.map((s, i) => {
    const r = rng(hash(`${s.kind}:${s.text}`));
    const rot = Math.round((r() * 16 - 8) * 10) / 10;
    const dy = Math.round((r() * 3 - 1.5) * 10) / 10;
    const size = [4.4, 5.2, 6][Math.floor(r() * 3)]!;
    const style = STICKER_STYLES[Math.floor(r() * STICKER_STYLES.length)]!;
    return { ...s, i, rot: s.kind === 'stamp' ? (i % 2 ? 9 : -10) : rot, dy, size, style };
  });
}
export function StickerCloud({ items, places, placesTitle, reduced, label }: P & { items: string[]; places: { country: string }[]; placesTitle: string; label?: string }) {
  const layout = useMemo(() => stickerLayout(items, places), [items, places]);
  return (
    <ul className="fn-stickers" aria-label={label}>
      {layout.map((s) => (
        <li key={`${s.kind}-${s.text}`}
          className={`${s.kind === 'stamp' ? 'fn-passport' : `fn-sticker ${s.style}`}${reduced ? '' : ' anim-drop'}`}
          style={{ ['--rot' as string]: `${s.rot}deg`, ['--dy' as string]: `${s.dy}cqw`, ['--fs' as string]: `${s.size}cqw`, ['--d' as string]: `${0.5 + s.i * 0.13}s` }}>
          {s.kind === 'stamp'
            ? <><span className="text-[5cqw] font-black uppercase leading-none" style={{ fontVariationSettings: '"wdth" 70' }}>{s.text}</span><span className="wr-mono text-[2.4cqw] uppercase">{placesTitle} 2026</span></>
            : s.text}
        </li>
      ))}
    </ul>
  );
}
export function OffClock({ d, reduced }: P & { d: NN<Model['offclock']> }) {
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <Reveal i={1} reduced={reduced}><Lede>{d.headline}</Lede></Reveal>
      <div className="mt-[6cqw] flex flex-1 flex-col"><StickerCloud items={d.items} places={d.places} placesTitle={d.placesTitle} reduced={reduced} label={d.title} /></div>
    </Page>
  );
}

// ---------------------------------------------------------------- 22 bookshelf
// Generative spines, no cover images. Hover (fine pointers) lifts and wiggles a spine;
// a tap or Enter pulls it out to a card; Esc or a tap outside puts it back. Touching the
// shelf pauses auto-advance, and taps here never turn the page.
type ShelfBook = NN<Model['bookshelf']>['books'][number];
const SPINE_INKS = ['#151515', '#3a2f28', '#5b1d17', '#1f3a5b', '#2d4a2f', '#4a3b12', '#8a1d14'];
export function spineOf(b: ShelfBook) {
  const r = rng(hash(`${b.title}|${b.author}`));
  const story = b.kind === 'story';
  const w = b.featured ? 15.5 : story ? 4.6 : b.pages ? 6 + Math.min(5, b.pages / 160) : 7.6;
  const h = b.featured ? 23 + r() * 3 : story ? 27 + r() * 6 : 32 + r() * 13;
  const bg = SPINE_INKS[Math.floor(r() * SPINE_INKS.length)]!;
  const band = 8 + r() * 18; // % from the end
  return { w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, bg, band: Math.round(band), bandLow: r() > 0.5 };
}
export function shelvesOf(books: ShelfBook[], max = 87, gap = 1.2) {
  // A series stays together as one unit; greedy fill, shelf order kept.
  const units: ShelfBook[][] = [];
  for (const b of books) { const last = units.at(-1); if (b.series && last?.[0]?.series === b.series) last.push(b); else units.push([b]); }
  const rows: ShelfBook[][] = [[]];
  let used = 0;
  for (const u of units) {
    const w = u.reduce((a, b) => a + spineOf(b).w + gap, 0);
    if (used + w > max && rows.at(-1)!.length) { rows.push([]); used = 0; }
    rows.at(-1)!.push(...u); used += w;
  }
  return rows;
}
export function Bookshelf({ d, reduced, pause }: P & { d: NN<Model['bookshelf']>; pause: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(() => shelvesOf(d.books), [d.books]);
  const spines = useRef(new Map<number, HTMLButtonElement | null>());
  const closeBtn = useRef<HTMLButtonElement | null>(null);
  const b = open !== null ? d.books[open] : undefined;
  useEffect(() => { if (open !== null) closeBtn.current?.focus({ preventScroll: true }); }, [open]);
  const close = () => { const i = open; setOpen(null); if (i !== null) spines.current.get(i)?.focus({ preventScroll: true }); };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape' && open !== null) { e.stopPropagation(); e.preventDefault(); close(); } };
  return (
    <Page title={d.title} stamps={d.stamps} reduced={reduced}>
      <div className="relative flex min-h-0 flex-1 flex-col" onKeyDown={onKey}>
        <Reveal i={1} reduced={reduced}><Lede>{d.line}</Lede></Reveal>
        <Reveal i={2} reduced={reduced} className="mt-[5cqw] flex flex-col gap-[4cqw]">
          <div data-interactive onPointerDown={pause} className="flex flex-col gap-[4cqw]">
            {rows.map((row, ri) => (
              <div key={ri} className="fn-shelf">
                {row.map((x) => {
                  const i = d.books.indexOf(x);
                  const sp = spineOf(x);
                  return (
                    <button key={x.title} ref={(el) => { spines.current.set(i, el); }} type="button"
                      className={`fn-spine${x.featured ? ' is-face' : ''}${x.kind === 'story' ? ' is-story' : ''}`}
                      aria-expanded={open === i} aria-label={`${x.title} by ${x.author}${x.kind === 'story' ? `, ${d.story.toLowerCase()}` : ''}`}
                      style={{ width: `${sp.w}cqw`, height: `${sp.h}cqw`, background: sp.bg, ['--band' as string]: `${sp.band}%` }}
                      onClick={() => { pause(); setOpen(open === i ? null : i); }}>
                      <span className={`fn-band${sp.bandLow ? ' is-low' : ''}`} aria-hidden="true" />
                      <span className="fn-spine-title">{x.title}</span>
                      {x.featured && <span className="fn-face-author" aria-hidden="true">{x.author}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </Reveal>
        {(d.pages || d.totalLine) && (
          <Reveal i={4} reduced={reduced} className="mt-[6cqw]">
            {d.totalLine && <p className="text-[5cqw] font-black leading-[1.05]" style={{ fontVariationSettings: '"wdth" 75' }}>{d.totalLine}</p>}
            {d.pages && <p className="text-[5cqw] font-black leading-[1.05]" style={{ fontVariationSettings: '"wdth" 75' }}>{d.pages}</p>}
            {d.stack && <p className="mt-[1.6cqw] text-[3.6cqw] leading-[1.25]">{d.stack}</p>}
          </Reveal>
        )}
        {b && (
          <div className="fn-pullout" data-interactive role="dialog" aria-label={`${b.title} by ${b.author}`}>
            <div className="fn-backdrop" onClick={close} />
            <div className={`fn-card fn-bookcard${reduced ? '' : ' anim-pull'}`}>
              <div className="text-[7cqw] font-black leading-[1]" style={{ fontVariationSettings: '"wdth" 70' }}>{b.title}</div>
              <div className="mt-[1.6cqw] text-[4cqw] font-bold">{b.author}</div>
              <div className="wr-mono mt-[1.6cqw] text-[2.8cqw] uppercase">{b.kind === 'story' ? d.story : b.pages ? `About ${num(b.pages)} pages` : ''}</div>
              <div className="mt-[4cqw] flex flex-wrap gap-[2.4cqw]">
                <a className="fn-btn" href={b.link} target="_blank" rel="noopener noreferrer">{d.open}<span className="sr-only"> (opens in a new tab)</span></a>
                <button ref={closeBtn} type="button" className="fn-btn is-ghost" onClick={close}>{d.close}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- 23 photos
export function Photos({ d, reduced }: P & { d: NN<Model['photos']> }) {
  return (
    <Page title={d.title} stamps={[]} reduced={reduced}>
      <div className="grid flex-1 grid-cols-2 content-center gap-[3cqw]">
        {d.list.slice(0, 4).map((p, i) => (
          <Reveal key={p.src} i={i + 1} reduced={reduced} className="fn-print">
            <img src={`${import.meta.env.BASE_URL}${p.src.replace(/^\//, '')}`} alt={p.alt} className="block aspect-[4/5] w-full object-cover" draggable={false} />
            {p.caption && <div className="wr-mono mt-[1cqw] text-[2.6cqw]">{p.caption}</div>}
          </Reveal>
        ))}
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- 25 summary: the receipt
function Barcode() {
  // Decorative only: seeded by a constant, never by anything from the data.
  const d = useMemo(() => {
    const r = rng(hash('field-notes-receipt'));
    let d = '';
    for (let x = 0; x < 100;) { const w = 0.6 + r() * 2.4; d += `M${x.toFixed(2)} 0h${w.toFixed(2)}v20h-${w.toFixed(2)}z`; x += w + 0.6 + r() * 1.8; }
    return d;
  }, []);
  return <svg viewBox="0 0 100 20" preserveAspectRatio="none" width="100%" height="30" aria-hidden="true"><path d={d} fill="currentColor" /></svg>;
}
export function Summary({ d, footer, year, reduced }: P & { d: Model['summary']; footer: string; year: number }) {
  return (
    <div className="flex h-full flex-col items-center justify-center">
      <Reveal reduced={reduced} className="relative w-full" y={30}>
        <span className="fn-tape" style={{ top: -10, left: '38%', transform: 'rotate(-3deg)', zIndex: 2 }} aria-hidden="true" />
        <div className="fn-frame relative px-[5cqw] pb-[4cqw] pt-[6cqw]" style={{ transform: reduced ? undefined : 'rotate(-1.2deg)' }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="wr-kicker">{d.kicker}</div>
              <div className="text-[9cqw] font-black leading-none" style={{ fontVariationSettings: '"wdth" 68' }}>{d.title}</div>
            </div>
            <span className="fn-stamp mt-1 shrink-0" style={{ fontSize: '3.4cqw' }}>{year}</span>
          </div>
          <dl className="wr-mono mt-[4cqw] text-[3.4cqw]">
            {d.rows.map((r) => (
              <div key={r.label} className="flex items-baseline gap-2 border-b border-dashed border-[color-mix(in_srgb,var(--ink)_45%,transparent)] py-[1.4cqw]">
                <dt className="uppercase">{r.label}</dt><dd className="ml-auto font-bold">{r.value}</dd>
              </div>
            ))}
          </dl>
          <div className="wr-kicker mt-[4cqw] mb-[1.5cqw]">Top repos</div>
          <ol className="text-[4.8cqw] font-bold leading-snug" style={{ fontVariationSettings: '"wdth" 75' }}>
            {d.top5.map((t) => (
              <li key={t.rank} className="flex items-center gap-2">
                <span className="wr-mono text-[3cqw]">{t.rank}</span>
                {t.label ? <span className="truncate">{t.label}</span> : <><span className="fn-redact" style={{ width: '30cqw', height: '3.8cqw' }} /><span className="sr-only">Redacted</span></>}
              </li>
            ))}
          </ol>
          <div className="mt-[4cqw]"><Barcode /></div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="wr-mono text-[2.4cqw]">{footer}</p>
          </div>
          <div className="mt-[2cqw]"><Stamps stamps={d.stamps} reduced={reduced} /></div>
        </div>
      </Reveal>
    </div>
  );
}
