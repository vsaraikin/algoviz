import { num, type Bar, type Span } from './types';

/** Lomuto's partition with the last value as the pivot, as in CLRS and on Wikipedia. */
export const PARTITION_CODE = [
  'def partition(a, lo, hi):',
  '    pivot = a[hi]',
  '    i = lo',
  '    for j in range(lo, hi):',
  '        if a[j] <= pivot:',
  '            a[i], a[j] = a[j], a[i]',
  '            i += 1',
  '    a[i], a[hi] = a[hi], a[i]',
  '    return i',
] as const;

/** Lines of PARTITION_CODE, counted from its `def`. */
export const PART = { def: 0, pivot: 1, i: 2, loop: 3, test: 4, swap: 5, inc: 6, place: 7, ret: 8 };

export interface Counters {
  comparisons: number;
  swaps: number;
}

export type PartitionEvent =
  | { type: 'test'; j: number; i: number; taken: boolean; lines: number[]; note: string }
  | {
      type: 'place';
      p: number;
      left: number;
      right: number;
      lines: number[];
      note: string;
    };

/**
 * Runs the partition on `bars` in place, one event per pass of the loop and one for the
 * final swap. `i` in a test event is its value after that pass. Returns the pivot's index.
 */
export function* partition(
  bars: Bar[],
  lo: number,
  hi: number,
  count: Counters,
): Generator<PartitionEvent, number> {
  const pivot = bars[hi].v;
  const p = num(pivot);
  let i = lo;
  for (let j = lo; j < hi; j++) {
    const v = num(bars[j].v);
    count.comparisons++;
    if (bars[j].v <= pivot) {
      const before = i;
      const other = num(bars[i].v);
      [bars[i], bars[j]] = [bars[j], bars[i]];
      count.swaps++;
      i++;
      yield {
        type: 'test',
        j,
        i,
        taken: true,
        lines: [PART.loop, PART.test, PART.swap, PART.inc],
        note:
          before === j
            ? `a[${j}] = ${v} ≤ ${p}. It is already at i, so the swap changes nothing, and i moves to ${i}.`
            : `a[${j}] = ${v} ≤ ${p}, so it joins the left part: swap it with a[${before}] = ${other} and move i to ${i}.`,
      };
    } else {
      yield {
        type: 'test',
        j,
        i,
        taken: false,
        lines: [PART.loop, PART.test],
        note: `a[${j}] = ${v} > ${p}, so it stays in the right part. i stays at ${i}.`,
      };
    }
  }
  [bars[i], bars[hi]] = [bars[hi], bars[i]];
  count.swaps++;
  const left = i - lo;
  const right = hi - i;
  let note: string;
  if (left === 0 && right === 0)
    note = `The pivot ${p} is the only value here, so it is already in its final place.`;
  else if (right === 0)
    note = `No value here is bigger than ${p}, so the pivot stays at a[${i}], in its final place. The right part is empty, and the left part is only one value shorter.`;
  else if (left === 0)
    note = `Every other value is bigger than ${p}, so the pivot goes to the front, a[${i}], its final place. The left part is empty, and the right part is only one value shorter.`;
  else
    note = `Swap the pivot ${p} into a[${i}]. Everything to its left is ≤ ${p} and everything to its right is bigger, so ${p} is in its final place.`;
  yield {
    type: 'place',
    p: i,
    left,
    right,
    lines: [PART.loop, PART.place, PART.ret],
    note,
  };
  return i;
}

/** The brackets under the two parts while the loop runs: [lo, i) and [i, upTo). */
export function partSpans(lo: number, i: number, upTo: number, pivot: number): Span[] {
  const spans: Span[] = [];
  if (i > lo) spans.push({ from: lo, to: i, label: `≤ ${num(pivot)}` });
  if (upTo > i) spans.push({ from: i, to: upTo, label: `> ${num(pivot)}` });
  return spans;
}
