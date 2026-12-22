import { num, toBars, type ArrayStep, type Pointer, type Tone } from './types';

export const HEAP_SORT_CODE = [
  'def heap_sort(a):',
  '    n = len(a)',
  '    for i in range(n // 2 - 1, -1, -1):',
  '        sift_down(a, i, n)',
  '    for end in range(n - 1, 0, -1):',
  '        a[0], a[end] = a[end], a[0]',
  '        sift_down(a, 0, end)',
  '',
  'def sift_down(a, i, n):',
  '    while True:',
  '        big = i',
  '        l, r = 2 * i + 1, 2 * i + 2',
  '        if l < n and a[l] > a[big]:',
  '            big = l',
  '        if r < n and a[r] > a[big]:',
  '            big = r',
  '        if big == i:',
  '            return',
  '        a[i], a[big] = a[big], a[i]',
  '        i = big',
] as const;

export interface HeapStep extends ArrayStep {
  kind: 'start' | 'look' | 'swap' | 'stay' | 'extract' | 'done';
  /** a[0:size] is the heap; the rest is sorted. */
  size: number;
  /** The node being sifted down, if any. */
  sinking: number | null;
}

export function runHeapSort(values: readonly number[]): HeapStep[] {
  const a = toBars(values);
  const n = a.length;
  const steps: HeapStep[] = [];
  let comparisons = 0;
  let swaps = 0;
  let size = n;
  let building = true;

  interface View {
    sinking?: number;
    compare?: number[];
    pointers?: Pointer[];
    vars?: [string, string][];
  }
  const record = (kind: HeapStep['kind'], lines: number[], note: string, view: View = {}) => {
    const tones: Tone[] = a.map((_, i) =>
      i >= size || kind === 'done'
        ? 'final'
        : i === view.sinking
          ? 'pivot'
          : view.compare?.includes(i)
            ? 'compare'
            : 'normal',
    );
    steps.push({
      kind,
      lines,
      note,
      bars: [...a],
      tones,
      pointers: view.pointers ?? [],
      band: size > 0 && kind !== 'done' ? [0, size] : null,
      spans: [
        ...(size > 0 && kind !== 'done'
          ? [{ from: 0, to: size, label: building ? 'heap being built' : 'heap' }]
          : []),
        ...(size < n ? [{ from: size, to: n, label: 'sorted' }] : []),
      ],
      vars: view.vars ?? [['n', String(n)]],
      comparisons,
      swaps,
      writes: 0,
      size,
      sinking: view.sinking ?? null,
    });
  };

  /** One sift-down, recorded pass by pass. `from` is the line that called it. */
  const siftDown = (start: number, limit: number, from: number) => {
    let i = start;
    let first = true;
    for (;;) {
      const big0 = i;
      let big = i;
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      const lines = [...(first ? [from, 8] : []), 9, 10, 11, 12];
      const looked: number[] = [];
      if (l < limit) {
        comparisons++;
        looked.push(l);
        if (a[l].v > a[big].v) {
          big = l;
          lines.push(13);
        }
      }
      lines.push(14);
      if (r < limit) {
        comparisons++;
        looked.push(r);
        if (a[r].v > a[big].v) {
          big = r;
          lines.push(15);
        }
      }
      lines.push(16);
      first = false;
      const v = num(a[i].v);
      const vars: [string, string][] = [
        ['n', String(limit)],
        ['i', String(i)],
        ['l', String(l)],
        ['r', String(r)],
        ['big', String(big)],
      ];
      const pointers: Pointer[] = [
        { name: 'i', at: i },
        ...looked.map((c) => ({ name: c === l ? 'l' : 'r', at: c })),
      ];
      const one = looked.length === 1;
      if (big === big0) {
        lines.push(17);
        record(
          'stay',
          lines,
          looked.length === 0
            ? `a[${i}] = ${v} has no children in the heap, so it stays where it is.`
            : `a[${i}] = ${v} has ${one ? `one child, ${num(a[l].v)}, and it is not` : `children ${num(a[l].v)} and ${num(a[r].v)}, and neither is`} bigger. So ${v} stays, and this part of the heap is in order.`,
          { sinking: i, compare: looked, pointers, vars },
        );
        return;
      }
      record(
        'look',
        lines,
        one
          ? `a[${i}] = ${v} has one child, ${num(a[big].v)}, and it is bigger, so the two are out of order.`
          : `a[${i}] = ${v} has children ${num(a[l].v)} and ${num(a[r].v)}. ${a[l].v === a[r].v ? `Both are ${num(a[big].v)}, so the left one is taken. It` : `The bigger one, ${num(a[big].v)},`} is bigger than ${v}, so the two are out of order.`,
        { sinking: i, compare: looked, pointers, vars },
      );
      [a[i], a[big]] = [a[big], a[i]];
      swaps++;
      record(
        'swap',
        [18, 19],
        `Swap them: ${v} moves down to index ${big}, and ${num(a[i].v)} moves up. Keep sifting ${v} from there.`,
        {
          sinking: big,
          pointers: [{ name: 'i', at: big }],
          vars: [...vars.slice(0, 1), ['i', String(big)], ...vars.slice(2)],
        },
      );
      i = big;
    }
  };

  record(
    'start',
    [0, 1],
    n <= 1
      ? `${n === 0 ? 'An empty array' : 'One value'} is already sorted, and the loops below do nothing.`
      : `First turn the array into a max-heap: a tree where each parent is at least as big as its children. a[i] has its children at 2i + 1 and 2i + 2. Fix every parent, from the last one, a[${(n >> 1) - 1}], back to the root.`,
  );

  for (let i = (n >> 1) - 1; i >= 0; i--) siftDown(i, n, 3);
  building = false;

  for (let end = n - 1; end > 0; end--) {
    const top = num(a[0].v);
    [a[0], a[end]] = [a[end], a[0]];
    swaps++;
    size = end;
    record(
      'extract',
      [4, 5],
      `${end === n - 1 ? 'The heap is ready. ' : ''}The root, ${top}, is the biggest value in the heap. Swap it to the end, a[${end}], its final place. The heap shrinks to ${end} ${end === 1 ? 'value' : 'values'}${end > 1 ? `, and the new root ${num(a[0].v)} has to sift down` : ''}.`,
      { pointers: [{ name: 'end', at: end }], vars: [['end', String(end)]] },
    );
    siftDown(0, end, 6);
  }
  size = 0;
  record(
    'done',
    [],
    n <= 1
      ? `${n === 0 ? 'An empty array' : 'One value'} is already sorted.`
      : `Sorted, with ${comparisons} comparisons and ${swaps} swaps, and no extra array.`,
  );
  return steps;
}
