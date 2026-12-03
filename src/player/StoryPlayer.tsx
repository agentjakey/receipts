import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import config from '../../wrapped.config.ts';
import { store, useReducedMotion } from './hooks.ts';
import type { SlideDef } from './types.ts';

const SPEEDS = [1, 1.5, 2] as const;
const HOLD_MS = 200;
const SWIPE_PX = 50;

function indexFromHash(slides: SlideDef[]): number | null {
  const m = location.hash.match(/^#\/s\/([\w-]+)/);
  if (!m) return null;
  const i = slides.findIndex((s) => s.id === m[1]);
  return i >= 0 ? i : null;
}

export interface StoryPlayerProps {
  slides: SlideDef[];
  storageKey: string;
  themeClass: string;
  footer: string;
  debug?: boolean;
}

export function StoryPlayer({ slides, storageKey, themeClass, footer, debug = false }: StoryPlayerProps) {
  const reduced = useReducedMotion();
  const n = slides.length;
  const [nav, setNav] = useState(() => {
    const fromHash = indexFromHash(slides);
    if (fromHash !== null) return { index: fromHash, dir: 1, from: -1, seq: 0 };
    const saved = store.get(storageKey);
    const i = saved ? slides.findIndex((s) => s.id === saved) : -1;
    return { index: i >= 0 ? i : 0, dir: 1, from: -1, seq: 0 };
  });
  const { index, dir, from, seq } = nav;
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [menu, setMenu] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [sound, setSound] = useState(false);
  const elapsed = useRef(0);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const slide = slides[index]!;
  const speed = SPEEDS[speedIdx]!;

  const go = useCallback((i: number) => {
    const target = Math.max(0, Math.min(n - 1, i));
    elapsed.current = 0;
    if (target === index) return;
    // A transition lets React split the next slide's mount into small chunks (no long tasks).
    startTransition(() => setNav((v) => ({ index: target, dir: target > index ? 1 : -1, from: index, seq: v.seq + 1 })));
  }, [index, n]);
  const next = useCallback(() => (index < n - 1 ? go(index + 1) : setPaused(true)), [go, index, n]);
  const prev = useCallback(() => go(index - 1), [go, index]);
  // Replay from the outro: done through the hash listener so no ref is touched during render.
  const restart = useCallback(() => { location.hash = `#/s/${slides[0]!.id}`; }, [slides]);

  // Auto-advance. Progress is written straight to the DOM so frames never re-render React.
  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; }, [next]);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const dur = slide.durationMs ?? config.durationsMs[slide.id] ?? config.defaultDurationMs;
    const loop = (now: number) => {
      const dt = now - last; last = now;
      const running = !paused && !held && !menu && document.visibilityState === 'visible';
      if (running) elapsed.current += dt * speed;
      const p = Math.min(1, elapsed.current / dur);
      const bar = bars.current[index];
      if (bar) bar.style.transform = `scaleX(${p})`;
      if (p >= 1 && running) { nextRef.current(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [index, paused, held, menu, speed, slide]);

  // Deep link + resume.
  useEffect(() => {
    history.replaceState(null, '', `${location.pathname}${location.search}#/s/${slide.id}`);
    store.set(storageKey, slide.id);
    const save = () => store.set(storageKey, slide.id);
    addEventListener('pagehide', save);
    return () => removeEventListener('pagehide', save);
  }, [slide.id, storageKey]);
  useEffect(() => {
    const onHash = () => { const i = indexFromHash(slides); if (i !== null) go(i); };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [go, slides]);

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const onButton = (e.target as HTMLElement | null)?.closest('button, a, input');
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === ' ' && !onButton) { e.preventDefault(); setPaused((p) => !p); }
      else if (e.key === 'Escape') { if (menu) setMenu(false); else setPaused(true); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [next, prev, menu]);

  // Signals that input handlers are attached (used by tests and share-card export).
  useEffect(() => { stageRef.current?.setAttribute('data-ready', '1'); }, []);

  // Touch and mouse: tap zones, hold to pause, swipe.
  // Prewarm: during idle time, lay out each slide once, invisibly, in its final state.
  // The first visit to a slide otherwise pays for text shaping of big variable-font
  // sizes inside the transition, which shows up as a long task on slow phones.
  const [warm, setWarm] = useState(-1);
  useEffect(() => {
    let i = 0, cancelled = false;
    // Safari has no requestIdleCallback; a short timeout is close enough there.
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const idle = (cb: () => void) => (ric ? ric(cb, { timeout: 1500 }) : setTimeout(cb, 250));
    const step = () => {
      if (cancelled) return;
      if (i >= n) { setWarm(-1); stageRef.current?.setAttribute('data-warm', 'done'); return; }
      setWarm(i++);
      requestAnimationFrame(() => requestAnimationFrame(() => idle(step)));
    };
    const t = window.setTimeout(() => idle(step), 700);
    return () => { cancelled = true; clearTimeout(t); };
  }, [n]);

  // Mounted slides: the current one plus its neighbours, laid out but invisible, so a page
  // turn is a paint and a composited animation instead of a fresh layout. The new neighbour
  // window is mounted in idle time after the transition, never during it.
  const [win, setWin] = useState<number[]>([index]);
  const [exiting, setExiting] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const t0 = window.setTimeout(() => setExiting(false), 650);
    const t1 = window.setTimeout(() => {
      const apply = () => { if (!cancelled) startTransition(() => setWin([index - 1, index, index + 1].filter((i) => i >= 0 && i < n))); };
      if (ric) ric(apply, { timeout: 1500 }); else apply();
    }, 750);
    return () => { cancelled = true; clearTimeout(t0); clearTimeout(t1); };
  }, [index, n]);
  const [lastSeq, setLastSeq] = useState(seq);
  if (lastSeq !== seq) { setLastSeq(seq); setExiting(from >= 0); }
  const mounted = [...new Set([...win, index, ...(exiting && from >= 0 ? [from] : [])])].sort((a, b) => a - b);

  const down = useRef<{ x: number; y: number; timer: number; held: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // Buttons and links inside a slide (quiz, bookshelf, outro links) are not page turns.
    if ((e.target as HTMLElement | null)?.closest('.wr-slide button, .wr-slide a, .wr-slide [data-interactive]')) return;
    const timer = window.setTimeout(() => { if (down.current) { down.current.held = true; setHeld(true); } }, HOLD_MS);
    down.current = { x: e.clientX, y: e.clientY, timer, held: false };
  };
  const endPointer = (e: React.PointerEvent, cancelled = false) => {
    const d = down.current;
    down.current = null;
    if (!d) return;
    clearTimeout(d.timer);
    if (d.held) { setHeld(false); return; }
    if (cancelled) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) next(); else prev(); return; }
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      if (e.clientX - rect.left < rect.width * 0.3) prev(); else next();
    }
  };

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (sound && !paused) a.play().catch(() => setSound(false)); else a.pause();
  }, [sound, paused]);

  const ambient = useMemo<CSSProperties>(() => ({ backgroundColor: `color-mix(in srgb, ${slide.palette.bg} 45%, #0b0b0b)` }), [slide.palette.bg]);
  // Moving between paper and a color moment: an ink flood (one disc scaling up, composited)
  // instead of a slide. One flood per transition and never back to back, far inside the
  // three-flashes rule. Reduced motion: plain crossfades everywhere.
  const prevSlide = from >= 0 ? slides[from] : undefined;
  const flood = !!prevSlide && (prevSlide.endLook ?? prevSlide.look ?? 'paper') !== (slide.look ?? 'paper');
  const floodColor = slide.palette.bg;
  const custom = { d: dir, flood: flood && !reduced };
  const first = from < 0; // first paint or a fresh load: no entrance motion
  // Page turns are CSS animations picked by class (compositor-only: opacity, translate, scale).
  // No animation JavaScript runs during a transition.
  const kind = first ? '' : reduced ? 'fade' : custom.flood ? 'flood' : dir > 0 ? 'fwd' : 'back';
  const roleClass = (role: 'current' | 'exit' | 'hidden') =>
    role === 'hidden' ? 'is-hidden' : role === 'current' ? `is-current${kind ? ` enter-${kind}` : ''}` : `is-exit${kind ? ` exit-${kind}` : ''}`;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const pauseNow = useCallback(() => setPaused(true), []);

  return (
    <div className={`wr-ambient ${themeClass}`} style={ambient}>
      <div
        ref={stageRef}
        className="wr-stage"
        role="region"
        aria-roledescription="story"
        aria-label={`Year in review, slide ${index + 1} of ${n}`}
        style={{ ['--bg' as string]: slide.palette.bg, ['--ink' as string]: slide.palette.ink, ['--accent' as string]: slide.palette.accent }}
        onPointerDown={onPointerDown}
        onPointerUp={(e) => endPointer(e)}
        onPointerCancel={(e) => endPointer(e, true)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {custom.flood && <div key={`flood-${seq}`} className="wr-flood-clip" aria-hidden="true"><div className="wr-flood" style={{ background: floodColor }} /></div>}
        {mounted.map((i) => {
          const s = slides[i]!;
          const role = i === index ? 'current' : exiting && i === from ? 'exit' : 'hidden';
          return (
            <section
              key={s.id}
              className={`wr-slide ${roleClass(role)}`}
              style={{ ['--bg' as string]: s.palette.bg, ['--ink' as string]: s.palette.ink, ['--accent' as string]: s.palette.accent }}
              aria-hidden={role !== 'current'}
              inert={role !== 'current'}
            >
              {s.render({ active: role === 'current', visit: role === 'current' ? seq : -1, reduced, restart, pause: pauseNow })}
            </section>
          );
        })}
        {warm >= 0 && !mounted.includes(warm) && (
          <div className="wr-slide wr-prewarm" aria-hidden="true" inert>
            {slides[warm]!.render({ active: false, visit: -1, reduced: true, restart: () => {}, pause: () => {} })}
          </div>
        )}

        <div className="wr-chrome" onPointerDown={stop} onPointerUp={stop}>
          <div className="wr-segments" aria-hidden="true">
            {slides.map((s, i) => (
              <span key={s.id} className="wr-seg">
                <span ref={(el) => { bars.current[i] = el; }} className="wr-seg-fill" style={{ transform: `scaleX(${i < index ? 1 : 0})` }} />
              </span>
            ))}
          </div>
          <div className="wr-controls">
            <button type="button" className="wr-btn" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'} aria-pressed={paused}>
              {paused ? <PlayIcon /> : <PauseIcon />}
            </button>
            <button type="button" className="wr-btn wr-btn-text" onClick={() => setSpeedIdx((s) => (s + 1) % SPEEDS.length)} aria-label={`Playback speed ${speed}x`}>
              {speed}x
            </button>
            <button type="button" className="wr-btn" onClick={() => { setMenu(true); }} aria-label="Jump to a slide" aria-haspopup="dialog" aria-expanded={menu}>
              <ListIcon />
            </button>
            {__HAS_AUDIO__ && (
              <button type="button" className="wr-btn wr-btn-text" onClick={() => setSound((s) => !s)} aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'}>
                {sound ? 'Sound on' : 'Sound off'}
              </button>
            )}
            <span className="wr-count" aria-hidden="true">{String(index + 1).padStart(2, '0')}/{String(n).padStart(2, '0')}</span>
          </div>
        </div>

        {held && <div className="wr-held" aria-hidden="true">Paused</div>}
        {menu && <JumpMenu slides={slides} current={index} onPick={(i) => { setMenu(false); go(i); }} onClose={() => setMenu(false)} />}
        {debug && <DebugPanel slide={slide} />}
        <div className="sr-only" aria-live="polite">{`Slide ${index + 1} of ${n}. ${slide.sr}`}</div>
        {__HAS_AUDIO__ && <audio ref={audio} src="/audio/loop.mp3" loop preload="none" />}
      </div>
      <p className="wr-footer">{footer}</p>
    </div>
  );
}

function JumpMenu({ slides, current, onPick, onClose }: { slides: SlideDef[]; current: number; onPick: (i: number) => void; onClose: () => void }) {
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { first.current?.focus(); }, []);
  return (
    <div className="wr-menu" role="dialog" aria-modal="true" aria-label="Jump to a slide" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="wr-menu-head">
        <span>Jump to</span>
        <button type="button" className="wr-btn wr-btn-text" onClick={onClose}>Close</button>
      </div>
      <ol>
        {slides.map((s, i) => (
          <li key={s.id}>
            <button type="button" ref={i === current ? first : undefined} className="wr-menu-item" aria-current={i === current ? 'step' : undefined} onClick={() => onPick(i)}>
              <span className="wr-menu-n">{String(i + 1).padStart(2, '0')}</span> {s.title}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DebugPanel({ slide }: { slide: SlideDef }) {
  return (
    <aside className="wr-debug" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <strong>sources: {slide.id}</strong>
      {slide.stamps.length > 0 && <p>stamps: {slide.stamps.join(' | ')}</p>}
      {slide.sources.length === 0 ? <p>No numbers on this slide.</p> : (
        <ul>{slide.sources.map((s) => <li key={s.label}><b>{s.label}</b> = {s.value}<br /><span>{s.source}</span></li>)}</ul>
      )}
    </aside>
  );
}

const PauseIcon = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" fill="currentColor" /><rect x="9.5" y="2" width="3.5" height="12" fill="currentColor" /></svg>;
const PlayIcon = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 2l10 6-10 6z" fill="currentColor" /></svg>;
const ListIcon = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="3" width="12" height="2" fill="currentColor" /><rect x="2" y="7" width="12" height="2" fill="currentColor" /><rect x="2" y="11" width="8" height="2" fill="currentColor" /></svg>;
