// The color moments. Field notes is the base; these few slides go full-bleed color with
// giant stretching type: the contributions reveal, the club reveal and the outro (the
// #1 reveal floods inside the top-repos slide, see paper.tsx). Stamps here print in ink.
import type { ReactNode } from 'react';
import { LOUD_PAIRS } from '../lib/cover.ts';
import { num } from '../lib/format.ts';
import type { Model } from './model.ts';
import { Stamps } from './paper.tsx';
import { CountUp, DailyStrip, Reveal, fitCqw } from './shared.tsx';

const pair = (i: number) => ({ bg: LOUD_PAIRS[i]![0], ink: LOUD_PAIRS[i]![1], accent: LOUD_PAIRS[i]![1] });
export const COLOR = { contributions: pair(0), top: pair(1), club: pair(2), outro: pair(3) };

/** Stretch wide, squeeze narrow, settle. A GPU transform; the resting shape is the font's real width axis. */
function Stretch({ children, reduced, className, settle = 100, delay = 0, style }: { children: ReactNode; reduced: boolean; className?: string; settle?: number; delay?: number; style?: React.CSSProperties }) {
  return (
    <div className={`${className ?? ''}${reduced ? '' : ' anim-stretch'}`} style={{ ...style, ['--wdth' as string]: settle, ['--d' as string]: `${delay}s`, transformOrigin: 'left center' }}>
      {children}
    </div>
  );
}

export function ContributionsMoment({ d, active, reduced }: { d: Model['contributions']; active: boolean; reduced: boolean }) {
  const total = num(d.total);
  return (
    <div className="flex h-full flex-col">
      <Reveal reduced={reduced} className="wr-kicker">{d.kicker} / {d.window}</Reveal>
      <div className="mt-[10cqw]" aria-label={`${total} contributions`}>
        <Stretch reduced={reduced} settle={88} className="loud-big tabular-nums" style={{ fontSize: `${fitCqw(total, 44, 172)}cqw` }}>
          <CountUp target={d.total} active={active} reduced={reduced} />
        </Stretch>
      </div>
      <Reveal i={2} reduced={reduced} className="mt-[5cqw]">
        <p className="text-[14.5cqw] font-black uppercase leading-[0.86]" style={{ fontVariationSettings: '"wdth" 62' }}>contributions</p>
      </Reveal>
      <Reveal i={3} reduced={reduced} className="mt-[6cqw]">
        <p className="text-[6.4cqw] font-bold leading-[1.1]">{d.line}</p>
      </Reveal>
      <Reveal i={4} reduced={reduced} className="mt-[3cqw]">
        {d.streak && <p className="wr-mono text-[3.4cqw] font-bold leading-[1.3]">{d.streak}</p>}
      </Reveal>
      <div className="mt-[4cqw]"><Stamps stamps={d.stamps} reduced={reduced} delay={1.2} /></div>
      <div className="-mx-[6cqw] mt-[4cqw] -mb-[26px] min-h-[110px] flex-1">
        <DailyStrip days={d.days} reduced={reduced} height="100%" gap={0.12} />
      </div>
    </div>
  );
}

export function ClubMoment({ d, reduced }: { d: NonNullable<Model['club']>; reduced: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <Reveal reduced={reduced} className="wr-kicker">{d.title}</Reveal>
      <Reveal i={1} reduced={reduced} className="mt-[4cqw]"><p className="text-[4.4cqw] font-bold leading-[1.15]">{d.line}</p></Reveal>
      <div className="mt-[4cqw]">
        <Stretch reduced={reduced} settle={70} delay={0.5} className="wr-wide text-[16cqw] font-black uppercase leading-[0.86]">{d.mine.name}</Stretch>
      </div>
      <Reveal i={4} reduced={reduced} className="mt-[4cqw]"><p className="text-[6cqw] font-bold leading-[1.1]">{d.mine.line}</p></Reveal>
      <Reveal i={5} reduced={reduced} className="mt-[2cqw]"><p className="wr-mono text-[3.4cqw] font-bold uppercase">{d.mine.role}</p></Reveal>
      <Reveal i={7} reduced={reduced} className="mt-auto pt-[4cqw]">
        <ul className="grid grid-cols-2 gap-[2cqw]">
          {d.clubs.map((c) => (
            <li key={c.id} className={`club-chip ${c.mine ? 'is-mine' : ''}`}>
              <div className="text-[3.8cqw] font-black leading-none" style={{ fontVariationSettings: '"wdth" 72' }}>{c.name}</div>
              <div className="wr-mono mt-[0.8cqw] text-[2.4cqw] leading-[1.25]">{c.rule}</div>
            </li>
          ))}
        </ul>
      </Reveal>
      <div className="mt-[3cqw]"><Stamps stamps={d.stamps} reduced={reduced} delay={1.4} /></div>
    </div>
  );
}

export function OutroMoment({ d, footer, reduced, restart }: { d: Model['outro']; footer: string; reduced: boolean; restart: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-1 flex-col justify-center">
        <Stretch reduced={reduced} settle={66} className="wr-wide text-[13cqw] font-black uppercase leading-[0.9]">{d.line}</Stretch>
      </div>
      {d.links.length > 0 && (
        <Reveal i={3} reduced={reduced}>
          <ul className="flex flex-wrap gap-[2.4cqw]">
            {d.links.map((l) => <li key={l.url}><a className="outro-link" href={l.url} target="_blank" rel="noreferrer">{l.label}</a></li>)}
          </ul>
        </Reveal>
      )}
      <Reveal i={5} reduced={reduced} className="mt-[5cqw] flex items-center justify-between gap-3">
        <button type="button" className="outro-link" onClick={restart}>{d.replay}</button>
        {d.make && <a className="outro-link" href={d.make.url} target="_blank" rel="noreferrer">{d.make.label}</a>}
      </Reveal>
      <p className="wr-mono mt-[4cqw] text-[2.6cqw]">{footer}</p>
    </div>
  );
}
