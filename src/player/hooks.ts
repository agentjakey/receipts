import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Counts from 0 to `target` once the slide is active. Reduced motion shows the final value. */
export function useCountUp(target: number, active: boolean, reduced: boolean, ms = 1400): number {
  const [v, setV] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    if (!active || reduced) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      setV(Math.round(target * easeOut(p)));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, active, reduced, ms]);
  return reduced ? target : v;
}

/** localStorage that never throws (private mode, disabled storage, quota). */
export const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};
