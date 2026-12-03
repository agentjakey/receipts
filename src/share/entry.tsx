import type { Root } from 'react-dom/client';
import type { Snapshot } from '../data/schema.ts';
import type { Content } from '../lib/content.ts';
import { buildModel } from '../slides/model.ts';
import { SHARE_SIZES, ShareCard, type ShareKind } from './ShareCard.tsx';

export function renderShare(root: Root, kind: string, snapshot: Snapshot, content: Content, siteUrl: string) {
  if (!(kind in SHARE_SIZES)) { root.render(<p>Unknown card.</p>); return; }
  const m = buildModel(snapshot, content);
  const siteLabel = siteUrl ? siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') : `${m.year} Wrapped`;
  document.documentElement.classList.add('share-mode');
  const c = content.copy.share ?? {};
  const fill = (v: unknown, d: string) => (typeof v === 'string' ? v : d).replaceAll('{{year}}', String(m.year));
  root.render(<ShareCard kind={kind as ShareKind} m={m} siteLabel={siteLabel} copy={{ kicker: fill(c.kicker, '{{year}} in review'), label: fill(c.label, 'contributions') }} />);
  void document.fonts.ready.then(() => requestAnimationFrame(() => document.documentElement.setAttribute('data-share-ready', '1')));
}
