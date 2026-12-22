import { num, toBars, type ArrayStep, type Bar, type Pointer, type Span, type Tone } from './types';

export const MERGE_SORT_CODE = [
  'def merge_sort(a, lo, hi):  # sorts a[lo:hi]',
  '    if hi - lo <= 1:',
  '        return',
  '    mid = (lo + hi) // 2',
  '    merge_sort(a, lo, mid)',
  '    merge_sort(a, mid, hi)',
  '    aux, i, j = [], lo, mid',
  '    while i < mid and j < hi:',
  '        if a[i] <= a[j]:',
  '            aux.append(a[i])',
  '            i += 1',
  '        else:',
  '            aux.append(a[j])',
  '            j += 1',
  '    aux += a[i:mid] + a[j:hi]',
  '    a[lo:hi] = aux',
] as const;

/** One call of merge_sort. `depth` 0 is the call on the whole array. */
export interface Call {
  lo: number;
  hi: number;
  depth: number;
}
export type CallState = 'waiting' | 'open' | 'running' | 'done';

export interface MergeStep extends ArrayStep {
  kind: 'base' | 'split' | 'merge' | 'take' | 'rest' | 'copy' | 'done';
  /** Every call the run makes, in the order they start. The same list on every step. */
  calls: Call[];
  callStates: CallState[];
  /** What aux holds; aux[k] lines up with a[auxRange[0] + k]. */
  aux: Bar[];
  auxRange: [number, number] | null;
  /** Index into `aux` of the value that just went in. */
  auxNew: number | null;
}

function callTree(n: number): Call[] {
  const calls: Call[] = [];
  const walk = (lo: number, hi: number, depth: number) => {
    calls.push({ lo, hi, depth });
    if (hi - lo <= 1) return;
    const mid = (lo + hi) >> 1;
    walk(lo, mid, depth + 1);
    walk(mid, hi, depth + 1);
  };
  walk(0, n, 0);
  return calls;
}

const list = (bars: Bar[]) =>
  bars.length <= 5
    ? bars.map((b) => num(b.v)).join(', ')
    : `${bars
        .slice(0, 4)
        .map((b) => num(b.v))
        .join(', ')} and ${bars.length - 4} more`;

/** Top-down merge sort, called as merge_sort(a, 0, len(a)). */
export function runMergeSort(values: readonly number[]): MergeStep[] {
  const a = toBars(values);
  const n = a.length;
  const calls = callTree(n);
  const steps: MergeStep[] = [];
  const done = new Set<number>();
  const open: number[] = [];
  let next = 0;
  let comparisons = 0;
  let writes = 0;

  interface View {
    band?: [number, number] | null;
    copied?: (i: number) => boolean;
    compare?: number;
    pointers?: Pointer[];
    spans?: Span[];
    aux?: Bar[];
    auxRange?: [number, number];
    auxNew?: number;
    vars?: [string, string][];
    final?: boolean;
  }
  const record = (kind: MergeStep['kind'], lines: number[], note: string, view: View = {}) => {
    const tones: Tone[] = a.map((_, i) =>
      view.final ? 'final' : i === view.compare ? 'compare' : view.copied?.(i) ? 'faded' : 'normal',
    );
    const top = open.at(-1);
    steps.push({
      kind,
      lines,
      note,
      bars: [...a],
      tones,
      pointers: view.pointers ?? [],
      band: view.band ?? null,
      spans: view.spans ?? [],
      vars: view.vars ?? [],
      comparisons,
      swaps: 0,
      writes,
      calls,
      callStates: calls.map((_, c) =>
        done.has(c) ? 'done' : c === top ? 'running' : open.includes(c) ? 'open' : 'waiting',
      ),
      aux: [...(view.aux ?? [])],
      auxRange: view.auxRange ?? null,
      auxNew: view.auxNew ?? null,
    });
  };

  const sort = (lo: number, hi: number, from: number[]) => {
    const id = next++;
    open.push(id);
    const vars = (mid: string, i: string, j: string): [string, string][] => [
      ['lo', String(lo)],
      ['mid', mid],
      ['hi', String(hi)],
      ['i', i],
      ['j', j],
    ];
    if (hi - lo <= 1) {
      done.add(id);
      record(
        'base',
        [...from, 0, 1, 2],
        hi === lo
          ? `merge_sort(a, ${lo}, ${hi}) gets no values, so there is nothing to sort.`
          : `merge_sort(a, ${lo}, ${hi}) gets one value, ${num(a[lo].v)}. One value is already sorted.`,
        { band: hi > lo ? [lo, hi] : null, vars: vars('–', '–', '–') },
      );
      open.pop();
      return;
    }
    const mid = (lo + hi) >> 1;
    record(
      'split',
      [...from, 0, 1, 3],
      `merge_sort(a, ${lo}, ${hi}) gets ${hi - lo} values. Split them at mid = ${mid} and sort each half first.`,
      { band: [lo, hi], vars: vars(String(mid), '–', '–') },
    );
    sort(lo, mid, [4]);
    sort(mid, hi, [5]);

    const aux: Bar[] = [];
    let i = lo;
    let j = mid;
    const halves: Span[] = [
      { from: lo, to: mid, label: 'left half' },
      { from: mid, to: hi, label: 'right half' },
    ];
    const merging = (extra: View): View => ({
      band: [lo, hi],
      copied: (x) => (x >= lo && x < i) || (x >= mid && x < j),
      pointers: [
        ...(i < mid ? [{ name: 'i', at: i }] : []),
        ...(j < hi ? [{ name: 'j', at: j }] : []),
      ],
      spans: halves,
      aux,
      auxRange: [lo, hi],
      vars: vars(String(mid), String(i), String(j)),
      ...extra,
    });
    record(
      'merge',
      [6],
      `Both halves are sorted now. Merge them into aux: compare the front values of the two halves and take the smaller one each time.`,
      merging({}),
    );
    while (i < mid && j < hi) {
      comparisons++;
      const x = a[i].v;
      const y = a[j].v;
      if (x <= y) {
        aux.push(a[i]);
        i++;
        record(
          'take',
          [7, 8, 9, 10],
          `a[${i - 1}] = ${num(x)} ≤ a[${j}] = ${num(y)}, so ${num(x)} goes to aux and i moves on.${x === y ? ' On a tie the left one goes first, so equal values keep their order.' : ''}`,
          merging({ compare: j, auxNew: aux.length - 1 }),
        );
      } else {
        aux.push(a[j]);
        j++;
        record(
          'take',
          [7, 8, 11, 12, 13],
          `a[${j - 1}] = ${num(y)} < a[${i}] = ${num(x)}, so ${num(y)} goes to aux and j moves on.`,
          merging({ compare: i, auxNew: aux.length - 1 }),
        );
      }
    }
    const rest = i < mid ? a.slice(i, mid) : a.slice(j, hi);
    const used = i < mid ? 'right' : 'left';
    aux.push(...rest);
    i = mid;
    j = hi;
    record(
      'rest',
      [7, 14],
      `The ${used} half is used up, so what is left of the other half (${list(rest)}) goes to the end of aux as it is. It is already sorted.`,
      merging({}),
    );
    a.splice(lo, hi - lo, ...aux);
    writes += hi - lo;
    done.add(id);
    record(
      'copy',
      [15],
      `Copy aux back over a[${lo}:${hi}]. These ${hi - lo} values are sorted now.`,
      { band: [lo, hi], vars: vars(String(mid), String(i), String(j)) },
    );
    open.pop();
  };

  sort(0, n, []);
  record(
    'done',
    [],
    n <= 1
      ? `${n === 0 ? 'An empty array' : 'One value'} is already sorted.`
      : `Sorted, with ${comparisons} comparisons and ${writes} writes to a. The number of writes depends only on n, not on the order of the values.`,
    { final: true },
  );
  return steps;
}
