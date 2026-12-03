// Share cards, rendered by scripts/share.ts at build time from the same public snapshot
// as the site (never from raw data). /?share=story | square | og
//   story  1080x1920  the receipt plus the "to name a few" stickers
//   square 1080x1350  the receipt
//   og     1200x627   link preview for someone who hasn't seen the story:
//                     name, year, one headline number, the receipt look
import type { CSSProperties } from 'react';
import type { Model } from '../slides/model.ts';
import { PAPER, Summary, StickerCloud } from '../slides/paper.tsx';
import { num } from '../lib/format.ts';

export const SHARE_SIZES = { story: [1080, 1920], square: [1080, 1350], og: [1200, 627] } as const;
export type ShareKind = keyof typeof SHARE_SIZES;

const paperVars = { ['--bg' as string]: PAPER.bg, ['--ink' as string]: PAPER.ink, ['--accent' as string]: PAPER.accent } as CSSProperties;

export type ShareCopy = { kicker: string; label: string };
export function ShareCard({ kind, m, siteLabel, copy }: { kind: ShareKind; m: Model; siteLabel: string; copy: ShareCopy }) {
  const [w, h] = SHARE_SIZES[kind];
  const frame: CSSProperties = { ...paperVars, width: w, height: h, background: PAPER.bg, color: PAPER.ink, position: 'relative', overflow: 'hidden', fontFamily: 'var(--font-display)' };
  if (kind === 'og') {
    const total = num(m.contributions.total);
    return (
      <div className="fn share-card" style={frame} data-share={kind}>
        <div style={{ position: 'absolute', left: 64, top: 56, width: 640 }}>
          <div className="wr-mono" style={{ fontSize: 22, letterSpacing: '0.12em', textTransform: 'uppercase' }}>{copy.kicker}</div>
          <div style={{ fontSize: 92, fontWeight: 900, lineHeight: 0.9, marginTop: 18, fontVariationSettings: '"wdth" 66' }}>{m.name}</div>
          <div style={{ fontSize: 168, fontWeight: 900, lineHeight: 0.86, marginTop: 40, letterSpacing: '-0.03em', fontVariationSettings: '"wdth" 70' }} className="tabular-nums">{total}</div>
          <div style={{ fontSize: 40, fontWeight: 800, marginTop: 8, fontVariationSettings: '"wdth" 75' }}>{copy.label}</div>
          <div className="wr-mono" style={{ fontSize: 20, marginTop: 34 }}>{siteLabel}</div>
        </div>
        <div className="share-box" style={{ position: 'absolute', right: 56, top: 40, width: 400, height: 760 }}>
          <Summary d={m.summary} footer={m.footer} year={Number(m.year)} reduced />
        </div>
      </div>
    );
  }
  return (
    <div className="fn share-card" style={frame} data-share={kind}>
      <div className="share-box" style={kind === 'story' ? { position: 'absolute', left: 190, right: 190, top: 70, height: 960 } : { position: 'absolute', left: 120, right: 120, top: 70, height: 1210 }}>
        <Summary d={m.summary} footer={m.footer} year={Number(m.year)} reduced />
      </div>
      {kind === 'story' && m.offclock && (
        <div className="share-box" style={{ position: 'absolute', left: 110, right: 110, top: 1060, height: 790, display: 'flex', flexDirection: 'column' }}>
          <div className="wr-kicker" style={{ textAlign: 'center', marginBottom: '3cqw' }}>{m.offclock.title}</div>
          <StickerCloud items={m.offclock.items} places={m.offclock.places} placesTitle={m.offclock.placesTitle} reduced />
        </div>
      )}
      <div className="wr-mono" style={{ position: 'absolute', left: 0, right: 0, bottom: kind === 'story' ? 34 : 26, textAlign: 'center', fontSize: 22 }}>{siteLabel}</div>
    </div>
  );
}
