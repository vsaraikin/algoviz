import { indicesAre, num, toBars, type ArrayStep, type Span, type Tone } from './types';

export const BINARY_SEARCH_CODE = [
  'def lower_bound(a, target):',
  '    lo, hi = 0, len(a)',
  '    while lo < hi:',
  '        mid = (lo + hi) // 2',
  '        if a[mid] < target:',
  '            lo = mid + 1',
  '        else:',
  '            hi = mid',
  '    return lo',
] as const;

export interface SearchStep extends ArrayStep {
  kind: 'start' | 'mid' | 'right' | 'left' | 'done';
  lo: number;
  hi: number;
  mid: number | null;
  /** The index returned, once the loop is over. */
  answer: number | null;
}

/**
 * The first index whose value is not smaller than `target` (C++'s lower_bound, LeetCode 35).
 * Binary search needs a sorted array, so the values are sorted first.
 */
export function runBinarySearch(values: readonly number[], target: number): SearchStep[] {
  const bars = toBars([...values].sort((x, y) => x - y));
  const a = bars.map((b) => b.v);
  const n = a.length;
  const t = num(target);
  const steps: SearchStep[] = [];
  let lo = 0;
  let hi = n;
  let comparisons = 0;

  const record = (
    kind: SearchStep['kind'],
    lines: number[],
    note: string,
    mid: number | null,
    answer: number | null = null,
  ) => {
    const tones: Tone[] = a.map((_, i) => {
      if (answer !== null) return i === answer ? 'final' : 'normal';
      if (i === mid && kind === 'mid') return 'compare';
      return i >= lo && i < hi ? 'normal' : 'faded';
    });
    const spans: Span[] = [];
    if (lo > 0) spans.push({ from: 0, to: lo, label: `< ${t}` });
    if (hi < n) spans.push({ from: hi, to: n, label: `≥ ${t}` });
    const pointers = [
      { name: 'lo', at: lo },
      { name: 'hi', at: hi },
    ];
    if (mid !== null && kind === 'mid') pointers.push({ name: 'mid', at: mid });
    steps.push({
      kind,
      lines,
      note,
      bars,
      tones,
      pointers,
      band: answer === null && lo < hi ? [lo, hi] : null,
      spans,
      vars: [
        ['target', t],
        ['lo', String(lo)],
        ['hi', String(hi)],
        ['mid', mid === null ? '–' : String(mid)],
        ['a[mid]', mid === null ? '–' : num(a[mid])],
      ],
      comparisons,
      swaps: 0,
      writes: 0,
      lo,
      hi,
      mid,
      answer,
    });
  };

  record(
    'start',
    [0, 1],
    n === 0
      ? 'The array is empty, so lo = hi = 0 and there is nothing to look at.'
      : `We want the first index whose value is at least ${t}. It lies between lo = 0 and hi = ${n}. hi starts one past the end, for the case where every value is smaller.`,
    null,
  );

  let mid: number | null = null;
  while (lo < hi) {
    mid = (lo + hi) >> 1;
    record(
      'mid',
      [2, 3],
      `${hi - lo} ${hi - lo === 1 ? 'index is' : 'indices are'} left. Look at the middle one: mid = (${lo} + ${hi}) // 2 = ${mid}.`,
      mid,
    );
    comparisons++;
    if (a[mid] < target) {
      const dropped = indicesAre(lo, mid);
      lo = mid + 1;
      record(
        'right',
        [4, 5],
        `a[${mid}] = ${num(a[mid])} is smaller than ${t}, and so is everything to its left. The answer is to the right: lo = ${lo}, and ${dropped} out.`,
        mid,
      );
    } else {
      const was = hi;
      hi = mid;
      record(
        'left',
        [4, 6, 7],
        `a[${mid}] = ${num(a[mid])} is not smaller than ${t}, so index ${mid} could be the answer, and nothing to its right can be a better one. hi = ${mid}${was - 1 > mid ? `, and ${indicesAre(mid + 1, was - 1)} out` : ''}.`,
        mid,
      );
    }
  }

  let note: string;
  if (n === 0)
    note = `The loop never runs, and the answer is 0: ${t} is not in the array, and it would go first.`;
  else if (lo === n)
    note = `lo and hi met at ${n}, past the end: every value is smaller than ${t}. So ${t} is not in the array, and it would go at the end, at index ${n}.`;
  else if (a[lo] === target) {
    let last = lo;
    while (last + 1 < n && a[last + 1] === target) last++;
    note = `lo and hi met at ${lo}, and a[${lo}] = ${t}: this is the first ${t} in the array.${last > lo ? ` The ${t}s go on to index ${last}.` : ''}`;
  } else
    note = `lo and hi met at ${lo}, and a[${lo}] = ${num(a[lo])}, not ${t}. So ${t} is not in the array. Index ${lo} is where it would go to keep the array sorted.`;
  record('done', [2, 8], note, mid, lo);
  return steps;
}
