import type { ReactNode } from 'react';

export interface Palette { bg: string; ink: string; accent: string }

export interface SourceNote { label: string; value: string; source: string }

export interface SlideRenderProps {
  active: boolean;
  /** Pause auto-advance (an interactive slide calls this when touched). */
  pause: () => void;
  /** Increments each time the slide becomes current (resets per-visit state like the quiz). -1 when not current. */
  visit: number;
  reduced: boolean;
  restart: () => void;
}

/** paper: the field-notes base. color: one of the few full-bleed color moments. */
export type Look = 'paper' | 'color';

export interface SlideDef {
  id: string;
  /** Shown in the jump menu. */
  title: string;
  durationMs?: number;
  palette: Palette;
  /** How the slide looks when it starts, and when it ends (a slide can flood into color). */
  look?: Look;
  endLook?: Look;
  /** Background the slide ends on, if it differs from palette.bg (used to pick the flood color). */
  endBg?: string;
  /** Plain-language summary for screen readers. */
  sr: string;
  /** Source stamps shown on the slide ("GitHub API, Dec 2"), mirrored in ?debug=1. */
  stamps: string[];
  /** Every number on the slide and where it came from (?debug=1). */
  sources: SourceNote[];
  render: (p: SlideRenderProps) => ReactNode;
}
