import { PART, PARTITION_CODE, partition, partSpans, type Counters } from './partition';
import { num, toBars, type ArrayStep, type Pointer, type Span, type Tone } from './types';

const SORT = [
  'def quicksort(a, lo, hi):',
  '    if lo < hi:',
  '        p = partition(a, lo, hi)',
  '        quicksort(a, lo, p - 1)',
  '        quicksort(a, p + 1, hi)',
  '',
] as const;
export const QUICKSORT_CODE = [...SORT, ...PARTITION_CODE];
const P = SORT.length;
const part = (lines: number[]) => lines.map((l) => l + P);

export interface Frame {
  lo: number;
  hi: number;
}

export interface QuicksortStep extends ArrayStep {
  kind: 'call' | 'test' | 'place' | 'base' | 'done';
  /** The calls waiting to finish, outermost first. The last one is running. */
  stack: Frame[];
  /** True once every partition so far left one side empty. */
  lopsided: boolean;
}

/** Quicksort with Lomuto's partition, called as quicksort(a, 0, len(a) - 1). */
export function runQuicksort(values: readonly number[]): QuicksortStep[] {
  const bars = toBars(values);
  const n = bars.length;
  const steps: QuicksortStep[] = [];
  const count: Counters = { comparisons: 0, swaps: 0 };
  const final = new Set<number>();
  const stack: Frame[] = [];
  let lopsided = true;

  interface View {
    band?: [number, number] | null;
    pivotAt?: number;
    compare?: number;
    pointers?: Pointer[];
    spans?: Span[];
    vars?: [string, string][];
  }
  const record = (kind: QuicksortStep['kind'], lines: number[], note: string, view: View = {}) => {
    const tones: Tone[] = bars.map((_, i) =>
      final.has(i)
        ? 'final'
        : i === view.pivotAt
          ? 'pivot'
          : i === view.compare
            ? 'compare'
            : 'normal',
    );
    steps.push({
      kind,
      lines,
      note,
      bars: [...bars],
      tones,
      pointers: view.pointers ?? [],
      band: view.band ?? null,
      spans: view.spans ?? [],
      vars: view.vars ?? [],
      comparisons: count.comparisons,
      swaps: count.swaps,
      writes: 0,
      stack: stack.map((f) => ({ ...f })),
      lopsided,
    });
  };

  const sort = (lo: number, hi: number, from: number[]) => {
    stack.push({ lo, hi });
    const frameVars = (pivot: string, i: string, j: string): [string, string][] => [
      ['lo', String(lo)],
      ['hi', String(hi)],
      ['pivot', pivot],
      ['i', i],
      ['j', j],
    ];
    if (lo >= hi) {
      if (lo === hi) final.add(lo);
      record(
        'base',
        [...from, 0, 1],
        lo === hi
          ? `quicksort(a, ${lo}, ${hi}) has one value, so it is already in its final place.`
          : `quicksort(a, ${lo}, ${hi}) is an empty range, so there is nothing to do.`,
        {
          band: lo === hi ? [lo, lo + 1] : null,
          vars: frameVars('–', '–', '–'),
        },
      );
      stack.pop();
      return;
    }

    const pivot = bars[hi].v;
    const pv = num(pivot);
    record(
      'call',
      [...from, 0, 1, 2, ...part([PART.def, PART.pivot, PART.i])],
      `quicksort(a, ${lo}, ${hi}) has ${hi - lo + 1} values. The pivot is the last one, ${pv}, and i = ${lo} marks where the next value ≤ ${pv} goes.`,
      {
        band: [lo, hi + 1],
        pivotAt: hi,
        pointers: [
          { name: 'i', at: lo },
          { name: 'pivot', at: hi },
        ],
        vars: frameVars(pv, String(lo), '–'),
      },
    );

    const run = partition(bars, lo, hi, count);
    let p = lo;
    for (let ev = run.next(); !ev.done; ev = run.next()) {
      const e = ev.value;
      if (e.type === 'test') {
        record('test', part(e.lines), e.note, {
          band: [lo, hi + 1],
          pivotAt: hi,
          compare: e.taken ? e.i - 1 : e.j,
          pointers: [
            { name: 'i', at: e.i },
            { name: 'j', at: e.j },
            { name: 'pivot', at: hi },
          ],
          spans: partSpans(lo, e.i, e.j + 1, pivot),
          vars: frameVars(pv, String(e.i), String(e.j)),
        });
      } else {
        p = e.p;
        final.add(p);
        if (e.left > 0 && e.right > 0) lopsided = false;
        record(
          'place',
          part(e.lines),
          e.right === 0 && e.left > 0 ? `${e.note} Sorted input does this every time.` : e.note,
          {
            band: [lo, hi + 1],
            pointers: [{ name: 'pivot', at: p }],
            spans: partSpans(lo, p, p, pivot).concat(
              p < hi ? [{ from: p + 1, to: hi + 1, label: `> ${pv}` }] : [],
            ),
            vars: frameVars(pv, String(p), '–'),
          },
        );
      }
    }
    sort(lo, p - 1, [3]);
    sort(p + 1, hi, [4]);
    stack.pop();
  };

  if (n > 0) sort(0, n - 1, []);

  const worst = (n * (n - 1)) / 2;
  let note: string;
  if (n <= 1) note = n === 0 ? 'An empty array is already sorted.' : 'One value is already sorted.';
  else
    note =
      `Sorted, with ${count.comparisons} comparisons and ${count.swaps} swaps. ` +
      (lopsided
        ? `Every pivot landed at the edge of its range. That is the worst case: n(n − 1)/2 = ${worst} comparisons.`
        : `The worst case for ${n} values is n(n − 1)/2 = ${worst} comparisons.`);
  record('done', [], note);
  return steps;
}
