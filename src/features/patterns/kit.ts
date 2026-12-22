import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { usePlayback } from '@/lib/usePlayback';

/**
 * The cursor of a run. A changed `key` means a new input, and a new input starts
 * from step 0. A `step` in the address opens the first run at that step.
 */
export function useRun<S>(steps: S[], key: string) {
  const [params] = useSearchParams();
  const [cursor, setCursor] = useState(() => ({
    key,
    index: Math.max(0, Math.floor(Number(params.get('step'))) || 0),
  }));
  const index = cursor.key === key ? Math.min(cursor.index, steps.length - 1) : 0;
  const seek = (i: number) => setCursor({ key, index: i });
  const canNext = index < steps.length - 1;
  const playback = usePlayback(() => {
    if (!canNext) return false;
    seek(index + 1);
    return true;
  });
  return { index, step: steps[index], seek, canNext, playback };
}

/** Writes the input into the address a moment after it stops changing. */
export function useSyncSearch(search: string) {
  const [, setParams] = useSearchParams();
  useEffect(() => {
    const id = window.setTimeout(() => setParams(search, { replace: true }), 250);
    return () => window.clearTimeout(id);
  }, [search, setParams]);
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Whole numbers separated by commas or spaces. */
export function parseInts(
  text: string,
  {
    min,
    max,
    most,
    fewest = 0,
    what,
  }: { min: number; max: number; most: number; fewest?: number; what: string },
): Parsed<number[]> {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const rule = `Use ${fewest > 0 ? `${fewest} to ${most}` : `up to ${most}`} whole numbers from ${min} to ${max}, separated by commas.`;
  if (parts.length > most) return { ok: false, error: `That is too many ${what}. ${rule}` };
  if (parts.length < fewest) return { ok: false, error: `That is too few ${what}. ${rule}` };
  const nums = parts.map(Number);
  if (nums.some((x, k) => !/^\d+$/.test(parts[k]) || x < min || x > max))
    return { ok: false, error: rule };
  return { ok: true, value: nums };
}

/** Lists in the address use dashes, which need no escaping. */
export const intsToParam = (xs: number[]) => xs.join('-');
export const intsFromParam = (
  text: string | null,
  ok: (xs: number[]) => boolean,
): number[] | null => {
  if (text === null) return null;
  const xs = text === '' ? [] : text.split('-').map(Number);
  return xs.every((x) => Number.isInteger(x)) && ok(xs) ? xs : null;
};

export const randomInt = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));

export const toneOf = (kind: string): 'normal' | 'bug' | 'good' =>
  kind === 'done' || kind === 'solution' ? 'good' : 'normal';
