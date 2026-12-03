import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import snapshot from '@snapshot';
import content from '@content';
import config from './lib/client-config.ts';
import { StoryPlayer } from './player/StoryPlayer.tsx';
import { buildSlides } from './slides/build.tsx';
import './styles.css';

const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';
// The demo (fictional user) always shows every slide, so tests and the template demo cover them all.
const slides = buildSlides(snapshot, content, __DEMO__ ? [] : config.disabledSlides);

document.title = `${content.owner.display_name}, ${snapshot.window.year}`;

const shareKind = params.get('share');
const root = createRoot(document.getElementById('root')!);
if (shareKind) {
  // Build-time share card render (scripts/share.ts). Lazy so the story bundle stays lean.
  void import('./share/entry.tsx').then(({ renderShare }) => renderShare(root, shareKind, snapshot, content, __SITE_URL__));
} else root.render(
  <StrictMode>
    <StoryPlayer
      slides={slides}
      storageKey={`wrapped:${snapshot.user.login}:${snapshot.window.year}`}
      themeClass="fn"
      footer={content.footer}
      debug={debug}
    />
  </StrictMode>,
);
