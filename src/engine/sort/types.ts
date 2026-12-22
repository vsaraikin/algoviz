/** One value in the array. `id` follows the value as it moves, so the picture can animate swaps. */
export interface Bar {
  id: number;
  v: number;
}

/**
 * How one slot of the array looks. The page's legend says what each one means there:
 * `compare` is being compared, `pivot` is the value everything is measured against,
 * `final` is in its final place, `faded` is out of the game.
 */
export type Tone = 'normal' | 'compare' | 'pivot' | 'final' | 'faded';

/** A variable that holds an index, drawn as a label above that slot. */
export interface Pointer {
  name: string;
  at: number;
}

/** A labelled stretch of slots, `from` included, `to` not, drawn as a bracket under them. */
export interface Span {
  from: number;
  to: number;
  label: string;
}

export interface ArrayStep {
  kind: string;
  /** Zero-based lines of the code listing this step runs. */
  lines: number[];
  note: string;
  bars: Bar[];
  /** One per slot. */
  tones: Tone[];
  pointers: Pointer[];
  /** The range being worked on, `from` included, `to` not. It is shaded. */
  band: [number, number] | null;
  spans: Span[];
  /** Values of the code's variables, in the order the code has them. */
  vars: [name: string, value: string][];
  comparisons: number;
  swaps: number;
  writes: number;
}

export const toBars = (values: readonly number[]): Bar[] => values.map((v, id) => ({ id, v }));

/** Writes numbers with a real minus sign. */
export const num = (v: number) => String(v).replace('-', '−');

/** "index 3" or "indices 3 to 6", for notes. */
export function indices(from: number, to: number): string {
  return from === to ? `index ${from}` : `indices ${from} to ${to}`;
}

/** "index 3 is" or "indices 3 to 6 are". */
export const indicesAre = (from: number, to: number) =>
  `${indices(from, to)} ${from === to ? 'is' : 'are'}`;

export const ordinal = (k: number) => {
  const tens = k % 100;
  if (tens >= 11 && tens <= 13) return `${k}th`;
  return `${k}${['th', 'st', 'nd', 'rd'][k % 10] ?? 'th'}`;
};
