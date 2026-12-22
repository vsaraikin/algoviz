import type { CSSProperties } from 'react';
import { num, type Tone } from '@/engine/sort/types';

/** The look of each tone. Pages give them names in their legend. */
export const TONE_CLASS: Record<Tone, string> = {
  normal: 'border border-ink/35 bg-ink/[0.07] text-ink',
  compare: 'bg-red text-on-red',
  pivot: 'bg-yellow text-on-yellow',
  final: 'bg-blue text-on-blue',
  faded: 'border border-dashed border-ink/30 text-muted opacity-60',
};

export type ToneNames = Partial<Record<Tone, string>>;

/** Columns shared by the array and every row drawn under it, so they line up. */
export const columns = (slots: number): CSSProperties => ({
  gridTemplateColumns: `repeat(${Math.max(1, slots)}, minmax(0, 1fr))`,
});

export interface Scale {
  lo: number;
  hi: number;
}

export function scaleOf(values: readonly number[]): Scale {
  const lo = Math.min(0, ...values);
  const hi = Math.max(lo + 1, ...values);
  return { lo, hi };
}

/** Height of a bar as a share of the area, so 0 and negative values still show. */
export const heightOf = (v: number, s: Scale) => 0.1 + (0.9 * (v - s.lo)) / (s.hi - s.lo);

/** Font size that fits the longest value in a column. */
export function fontFor(colWidth: number, values: readonly number[]) {
  const chars = Math.max(1, ...values.map((v) => num(v).length));
  return Math.max(8, Math.min(14, (colWidth - 4) / (chars * 0.62)));
}
