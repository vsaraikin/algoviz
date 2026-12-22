import { mulberry32 } from '@/lib/random';
import { num } from './types';

export const MAX_VALUES = 32;
export const MIN_VALUE = -99;
export const MAX_VALUE = 99;

export type PresetId = 'random' | 'sorted' | 'reversed' | 'duplicates' | 'nearly';

export const PRESET_NAMES: Record<PresetId, string> = {
  random: 'Random',
  sorted: 'Sorted',
  reversed: 'Reversed',
  duplicates: 'Duplicates',
  nearly: 'Nearly sorted',
};

const ascending = (a: number, b: number) => a - b;

/** An array of `n` values of one kind. The same seed gives the same array. */
export function makePreset(id: PresetId, n: number, seed: number): number[] {
  const rand = mulberry32(seed);
  const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const values = Array.from({ length: n }, () => pick(1, 99));
  switch (id) {
    case 'random':
      return values;
    case 'sorted':
      return values.sort(ascending);
    case 'reversed':
      return values.sort((a, b) => b - a);
    case 'duplicates': {
      const few = Array.from({ length: Math.max(2, Math.ceil(n / 4)) }, () => pick(1, 99));
      return values.map(() => few[pick(0, few.length - 1)]);
    }
    case 'nearly': {
      values.sort(ascending);
      for (let s = 0; s < Math.max(1, Math.floor(n / 8)) && n > 1; s++) {
        const i = pick(0, n - 2);
        [values[i], values[i + 1]] = [values[i + 1], values[i]];
      }
      return values;
    }
  }
}

export function shuffle(values: readonly number[], seed: number): number[] {
  const rand = mulberry32(seed);
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type Parsed = { ok: true; values: number[] } | { ok: false; error: string };

/** Reads "5, 3, 8" or "5 3 8". The error says what is wrong and how to fix it. */
export function parseValues(text: string, max = MAX_VALUES): Parsed {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) return { ok: false, error: 'Type at least one number.' };
  if (parts.length > max)
    return { ok: false, error: `Up to ${max} values fit. This has ${parts.length}.` };
  const values: number[] = [];
  for (const p of parts) {
    const clean = p.replace('−', '-');
    if (!/^[-+]?\d+$/.test(clean))
      return { ok: false, error: `“${p}” is not a whole number. Separate numbers with commas.` };
    const v = Number(clean);
    if (v < MIN_VALUE || v > MAX_VALUE)
      return {
        ok: false,
        error: `Use numbers from ${num(MIN_VALUE)} to ${MAX_VALUE}. ${num(v)} is out of range.`,
      };
    values.push(v);
  }
  return { ok: true, values };
}

/** The form used in links: `5,3,8`. */
export const formatValues = (values: readonly number[]) => values.join(',');

export const isSorted = (values: readonly number[]) =>
  values.every((v, i) => i === 0 || values[i - 1] <= v);
