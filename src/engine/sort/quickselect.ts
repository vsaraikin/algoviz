import { PART, PARTITION_CODE, partition, partSpans, type Counters } from './partition';
import {
  indicesAre,
  num,
  ordinal,
  toBars,
  type ArrayStep,
  type Pointer,
  type Span,
  type Tone,
} from './types';

const SELECT = [
  'def find_kth_largest(a, k):',
  '    target = len(a) - k',
  '    lo, hi = 0, len(a) - 1',
  '    while True:',
  '        p = partition(a, lo, hi)',
  '        if p == target:',
  '            return a[p]',
  '        if p < target:',
  '            lo = p + 1',
  '        else:',
  '            hi = p - 1',
  '',
] as const;
export const QUICKSELECT_CODE = [...SELECT, ...PARTITION_CODE];
const P = SELECT.length;
const part = (lines: number[]) => lines.map((l) => l + P);

export interface SelectStep extends ArrayStep {
  kind: 'start' | 'call' | 'test' | 'place' | 'right' | 'left' | 'done' | 'invalid';
  lo: number;
  hi: number;
  /** The value returned, on the last step. */
  answer: number | null;
}

/** LeetCode 215: the k-th largest value, by quickselect with Lomuto's partition. */
export function runQuickselect(values: readonly number[], k: number): SelectStep[] {
  const bars = toBars(values);
  const n = bars.length;
  const steps: SelectStep[] = [];
  const count: Counters = { comparisons: 0, swaps: 0 };
  const target = n - k;
  const dropped = new Set<number>();
  let lo = 0;
  let hi = n - 1;

  interface View {
    pivotAt?: number;
    compare?: number;
    answer?: number;
    pointers?: Pointer[];
    spans?: Span[];
    pivot?: string;
    i?: string;
    j?: string;
  }
  const record = (kind: SelectStep['kind'], lines: number[], note: string, view: View = {}) => {
    const tones: Tone[] = bars.map((_, i) =>
      i === view.answer
        ? 'final'
        : dropped.has(i)
          ? 'faded'
          : i === view.pivotAt
            ? 'pivot'
            : i === view.compare
              ? 'compare'
              : 'normal',
    );
    const pointers = [...(view.pointers ?? [])];
    if (n > 0 && k >= 1 && k <= n) pointers.push({ name: 'target', at: target });
    steps.push({
      kind,
      lines,
      note,
      bars: [...bars],
      tones,
      pointers,
      band: view.answer === undefined && lo <= hi && n > 0 ? [lo, hi + 1] : null,
      spans: view.spans ?? [],
      vars: [
        ['k', String(k)],
        ['target', n > 0 ? String(target) : '–'],
        ['lo', String(lo)],
        ['hi', String(hi)],
        ['pivot', view.pivot ?? '–'],
        ['i', view.i ?? '–'],
        ['j', view.j ?? '–'],
      ],
      comparisons: count.comparisons,
      swaps: count.swaps,
      writes: 0,
      lo,
      hi,
      answer: view.answer === undefined ? null : bars[view.answer].v,
    });
  };

  if (n === 0 || k < 1 || k > n) {
    record(
      'invalid',
      [],
      n === 0
        ? 'The array is empty, so it has no k-th largest value.'
        : `k must be from 1 to ${n}, the number of values. ${k} is not.`,
    );
    return steps;
  }

  const kth = `${ordinal(k)} largest`;
  record(
    'start',
    [0, 1, 2],
    `Sorted, the ${kth} value would sit at index n − k = ${n} − ${k} = ${target}. So we look for the value that belongs at index ${target}, without sorting the rest.`,
  );

  for (;;) {
    const pivot = bars[hi].v;
    const pv = num(pivot);
    record(
      'call',
      [3, 4, ...part([PART.def, PART.pivot, PART.i])],
      lo === hi
        ? `Only a[${lo}] is left. Partition it anyway: it is its own pivot.`
        : `Partition a[${lo}..${hi}] around the last value, pivot = ${pv}. i = ${lo} marks where the next value ≤ ${pv} goes.`,
      {
        pivotAt: hi,
        pointers: [
          { name: 'i', at: lo },
          { name: 'pivot', at: hi },
        ],
        pivot: pv,
        i: String(lo),
      },
    );
    const run = partition(bars, lo, hi, count);
    let p = lo;
    for (let ev = run.next(); !ev.done; ev = run.next()) {
      const e = ev.value;
      if (e.type === 'test') {
        record('test', part(e.lines), e.note, {
          pivotAt: hi,
          compare: e.taken ? e.i - 1 : e.j,
          pointers: [
            { name: 'i', at: e.i },
            { name: 'j', at: e.j },
            { name: 'pivot', at: hi },
          ],
          spans: partSpans(lo, e.i, e.j + 1, pivot),
          pivot: pv,
          i: String(e.i),
          j: String(e.j),
        });
      } else {
        p = e.p;
        record('place', part(e.lines), e.note, {
          pivotAt: p,
          pointers: [{ name: 'pivot', at: p }],
          spans: partSpans(lo, p, p, pivot).concat(
            p < hi ? [{ from: p + 1, to: hi + 1, label: `> ${pv}` }] : [],
          ),
          pivot: pv,
          i: String(p),
        });
      }
    }

    if (p === target) {
      record(
        'done',
        [5, 6],
        `The pivot landed on index ${target}, the one we want. The ${kth} value is ${num(bars[p].v)}, found with ${count.comparisons} comparisons.`,
        { answer: p, pointers: [{ name: 'p', at: p }] },
      );
      return steps;
    }
    if (p < target) {
      for (let i = lo; i <= p; i++) dropped.add(i);
      const gone = indicesAre(lo, p);
      lo = p + 1;
      record(
        'right',
        [5, 7, 8],
        `The pivot landed on ${p}, left of index ${target}. So the answer is on the right: lo = ${lo}, and ${gone} dropped for good.`,
        { pointers: [{ name: 'p', at: p }] },
      );
    } else {
      for (let i = p; i <= hi; i++) dropped.add(i);
      const gone = indicesAre(p, hi);
      hi = p - 1;
      record(
        'left',
        [5, 7, 9, 10],
        `The pivot landed on ${p}, right of index ${target}. So the answer is on the left: hi = ${hi}, and ${gone} dropped for good.`,
        { pointers: [{ name: 'p', at: p }] },
      );
    }
  }
}
