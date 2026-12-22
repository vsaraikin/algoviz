import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import { BINARY_SEARCH_CODE, runBinarySearch } from './binarySearch';
import { HEAP_SORT_CODE, runHeapSort } from './heapSort';
import { formatValues, makePreset, parseValues, shuffle, type PresetId } from './input';
import { MERGE_SORT_CODE, runMergeSort } from './mergeSort';
import { QUICKSELECT_CODE, runQuickselect } from './quickselect';
import { QUICKSORT_CODE, runQuicksort } from './quicksort';
import type { ArrayStep } from './types';

const ascending = (x: number, y: number) => x - y;
const sorted = (a: readonly number[]) => [...a].sort(ascending);

/** Hundreds of arrays: empty, one value, many duplicates, sorted, reversed, random. */
function inputs(): number[][] {
  const out: number[][] = [[], [7], [3, 3], [2, 1], [5, 5, 5, 5, 5], [-3, 0, -3, 99, -99]];
  for (let seed = 1; seed <= 300; seed++) {
    const rand = mulberry32(seed);
    const n = Math.floor(rand() * 33);
    const spread = [2, 5, 20, 199][seed % 4];
    out.push(Array.from({ length: n }, () => Math.floor(rand() * spread) - (seed % 3 ? 0 : 99)));
  }
  const kinds: PresetId[] = ['random', 'sorted', 'reversed', 'duplicates', 'nearly'];
  for (const kind of kinds) for (const n of [1, 2, 3, 8, 17, 32]) out.push(makePreset(kind, n, n));
  return out;
}
const INPUTS = inputs();

/**
 * Checks every step: lines exist, one tone per slot, pointers and brackets in range, counters
 * only go up, ids stay a permutation. Plain checks, because expect() per item is slow here.
 */
function checkSteps(steps: ArrayStep[], code: readonly string[], n: number, endSlot = false) {
  const fail = (s: ArrayStep, why: string) => {
    throw new Error(`${why} at "${s.note}"`);
  };
  if (steps.length === 0) throw new Error('no steps');
  steps.forEach((s, k) => {
    if (s.lines.some((l) => code[l] === undefined)) fail(s, `line out of range ${s.lines}`);
    if (new Set(s.lines).size !== s.lines.length) fail(s, 'repeated line');
    if (s.bars.length !== n || s.tones.length !== n) fail(s, 'wrong length');
    if (s.pointers.some((p) => p.at < 0 || p.at >= (endSlot ? n + 1 : n))) fail(s, 'pointer');
    if (s.spans.some((sp) => sp.from >= sp.to || sp.to > n || sp.from < 0)) fail(s, 'span');
    if (s.note.length < 10 || /undefined|NaN/.test(s.note)) fail(s, 'note');
    if (new Set(s.bars.map((b) => b.id)).size !== n) fail(s, 'ids');
    const prev = steps[k - 1];
    if (
      prev &&
      (s.comparisons < prev.comparisons || s.swaps < prev.swaps || s.writes < prev.writes)
    )
      fail(s, 'counter went down');
  });
}

const valuesOf = (s: ArrayStep) => s.bars.map((b) => b.v);

// Plain versions of each algorithm that only count, to check the counters against.
function countQuicksort(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let swaps = 0;
  const swap = (i: number, j: number) => {
    [a[i], a[j]] = [a[j], a[i]];
    swaps++;
  };
  const partition = (lo: number, hi: number) => {
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) {
      comparisons++;
      if (a[j] <= pivot) swap(i++, j);
    }
    swap(i, hi);
    return i;
  };
  const sort = (lo: number, hi: number) => {
    if (lo < hi) {
      const p = partition(lo, hi);
      sort(lo, p - 1);
      sort(p + 1, hi);
    }
  };
  sort(0, a.length - 1);
  return { a, comparisons, swaps };
}

function countMergeSort(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let writes = 0;
  const sort = (lo: number, hi: number) => {
    if (hi - lo <= 1) return;
    const mid = (lo + hi) >> 1;
    sort(lo, mid);
    sort(mid, hi);
    const aux: number[] = [];
    let i = lo;
    let j = mid;
    while (i < mid && j < hi) {
      comparisons++;
      aux.push(a[i] <= a[j] ? a[i++] : a[j++]);
    }
    aux.push(...a.slice(i, mid), ...a.slice(j, hi));
    for (let k = 0; k < aux.length; k++) a[lo + k] = aux[k];
    writes += aux.length;
  };
  sort(0, a.length);
  return { a, comparisons, writes };
}

function countHeapSort(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let swaps = 0;
  const sift = (i: number, n: number) => {
    for (;;) {
      let big = i;
      const l = 2 * i + 1;
      const r = l + 1;
      if (l < n && (comparisons++, a[l] > a[big])) big = l;
      if (r < n && (comparisons++, a[r] > a[big])) big = r;
      if (big === i) return;
      [a[i], a[big]] = [a[big], a[i]];
      swaps++;
      i = big;
    }
  };
  for (let i = (a.length >> 1) - 1; i >= 0; i--) sift(i, a.length);
  for (let end = a.length - 1; end > 0; end--) {
    [a[0], a[end]] = [a[end], a[0]];
    swaps++;
    sift(0, end);
  }
  return { a, comparisons, swaps };
}

const lowerBound = (a: number[], t: number) => {
  const i = a.findIndex((v) => v >= t);
  return i === -1 ? a.length : i;
};

describe('quicksort', () => {
  it('sorts every input and counts like a plain version', () => {
    for (const input of INPUTS) {
      const steps = runQuicksort(input);
      checkSteps(steps, QUICKSORT_CODE, input.length);
      const last = steps.at(-1)!;
      const plain = countQuicksort(input);
      expect(valuesOf(last)).toEqual(sorted(input));
      expect(last.comparisons).toBe(plain.comparisons);
      expect(last.swaps).toBe(plain.swaps);
      expect(last.kind).toBe('done');
      expect(last.tones.every((t) => t === 'final')).toBe(true);
    }
  });

  it('marks a pivot final only where it ends up', () => {
    for (const input of INPUTS.slice(0, 80)) {
      const want = sorted(input);
      const wrong = runQuicksort(input).filter((s) =>
        s.tones.some((t, i) => t === 'final' && s.bars[i].v !== want[i]),
      );
      expect(wrong).toEqual([]);
    }
  });

  it('calls sorted input the worst case, and random input not', () => {
    const asc = Array.from({ length: 10 }, (_, i) => i + 1);
    const worst = runQuicksort(asc).at(-1)!;
    expect(worst.comparisons).toBe(45);
    expect(worst.note).toContain('That is the worst case: n(n − 1)/2 = 45');
    expect(runQuicksort(asc).some((s) => s.note.includes('Sorted input does this'))).toBe(true);

    const mixed = runQuicksort([6, 3, 9, 1, 8, 2, 7, 4, 10, 5]).at(-1)!;
    expect(mixed.comparisons).toBeLessThan(45);
    expect(mixed.note).not.toContain('That is the worst case');
    expect(mixed.note).toContain('The worst case for 10 values is n(n − 1)/2 = 45');
  });

  it('says the worst case exactly when the comparisons reach n(n - 1)/2', () => {
    for (const input of INPUTS) {
      const n = input.length;
      if (n < 2) continue;
      const last = runQuicksort(input).at(-1)!;
      expect(last.note.includes('That is the worst case')).toBe(
        last.comparisons === (n * (n - 1)) / 2,
      );
    }
  });

  it('keeps the running call on top of the stack', () => {
    const steps = runQuicksort([3, 1, 2]);
    expect(steps[0].stack).toEqual([{ lo: 0, hi: 2 }]);
    const base = steps.find((s) => s.kind === 'base')!;
    expect(base.stack.length).toBe(2);
    expect(base.note).toMatch(/quicksort\(a, \d, \d\)/);
  });

  it('says when a swap changes nothing', () => {
    const steps = runQuicksort([1, 2, 3]);
    expect(steps.find((s) => s.kind === 'test')!.note).toContain('the swap changes nothing');
  });
});

describe('merge sort', () => {
  it('sorts every input and counts like a plain version', () => {
    for (const input of INPUTS) {
      const steps = runMergeSort(input);
      checkSteps(steps, MERGE_SORT_CODE, input.length);
      const last = steps.at(-1)!;
      const plain = countMergeSort(input);
      expect(valuesOf(last)).toEqual(sorted(input));
      expect(last.comparisons).toBe(plain.comparisons);
      expect(last.writes).toBe(plain.writes);
      expect(last.callStates.every((c) => c === 'done')).toBe(true);
    }
  });

  it('is stable: equal values keep their order', () => {
    const steps = runMergeSort([2, 1, 2, 1, 2]);
    const ids = steps.at(-1)!.bars.map((b) => b.id);
    expect(ids).toEqual([1, 3, 0, 2, 4]);
    expect(steps.some((s) => s.note.includes('On a tie the left one goes first'))).toBe(true);
  });

  it('fills aux in order, and never past its range', () => {
    for (const input of INPUTS.slice(0, 80))
      for (const s of runMergeSort(input)) {
        if (!s.auxRange) continue;
        const [lo, hi] = s.auxRange;
        expect(s.aux.length).toBeLessThanOrEqual(hi - lo);
        expect(s.aux.map((b) => b.v)).toEqual(sorted(s.aux.map((b) => b.v)));
      }
  });

  it('has one running call, except once a call is finished', () => {
    const steps = runMergeSort([5, 1, 4, 2, 3]);
    for (const s of steps) {
      const running = s.callStates.filter((c) => c === 'running').length;
      expect(running).toBe(['split', 'merge', 'take', 'rest'].includes(s.kind) ? 1 : 0);
    }
  });
});

describe('heap sort', () => {
  it('sorts every input and counts like a plain version', () => {
    for (const input of INPUTS) {
      const steps = runHeapSort(input);
      checkSteps(steps, HEAP_SORT_CODE, input.length);
      const last = steps.at(-1)!;
      const plain = countHeapSort(input);
      expect(valuesOf(last)).toEqual(sorted(input));
      expect(last.comparisons).toBe(plain.comparisons);
      expect(last.swaps).toBe(plain.swaps);
    }
  });

  it('has a max-heap in front of the sorted part at every extraction', () => {
    for (const input of INPUTS.slice(0, 100)) {
      const want = sorted(input);
      for (const s of runHeapSort(input).filter((x) => x.kind === 'extract')) {
        const a = valuesOf(s);
        for (let i = s.size; i < a.length; i++) expect(a[i]).toBe(want[i]);
      }
    }
    for (const input of INPUTS.slice(0, 100)) {
      const steps = runHeapSort(input);
      const firstExtract = steps.find((x) => x.kind === 'extract');
      if (!firstExtract) continue;
      // Just before the first extraction the whole array is a max-heap.
      const a = valuesOf(steps[steps.indexOf(firstExtract) - 1]);
      for (let i = 1; i < a.length; i++) expect(a[(i - 1) >> 1]).toBeGreaterThanOrEqual(a[i]);
    }
  });

  it('describes one child and ties truthfully', () => {
    const notes = runHeapSort([1, 2]).map((s) => s.note);
    expect(notes.some((t) => t.includes('has one child, 2, and it is bigger'))).toBe(true);
    const tie = runHeapSort([1, 5, 5]).map((s) => s.note);
    expect(tie.some((t) => t.includes('Both are 5, so the left one is taken'))).toBe(true);
  });
});

describe('binary search (lower bound)', () => {
  it('finds the first index not below the target, present or not', () => {
    for (const input of INPUTS) {
      const a = sorted(input);
      const targets = [...new Set([...a, -100, 100, ...a.map((v) => v + 1)])];
      for (const t of targets.slice(0, 12)) {
        const steps = runBinarySearch(input, t);
        checkSteps(steps, BINARY_SEARCH_CODE, a.length, true);
        const last = steps.at(-1)!;
        const want = lowerBound(a, t);
        expect(last.answer).toBe(want);
        expect(valuesOf(last)).toEqual(a);
        expect(last.comparisons).toBe(steps.filter((s) => s.kind === 'mid').length);
        expect(last.comparisons).toBeLessThanOrEqual(Math.ceil(Math.log2(a.length + 1)));
        const found = a.includes(t);
        expect(last.note.includes('not in the array')).toBe(!found);
        if (found) expect(last.note, `${a} ${t}`).toContain(`this is the first`);
      }
    }
  });

  it('keeps everything left of lo below the target and everything from hi on at or above it', () => {
    for (const input of INPUTS.slice(0, 100)) {
      const a = sorted(input);
      const t = a[a.length >> 1] ?? 0;
      const broken = runBinarySearch(input, t).filter(
        (s) => a.slice(0, s.lo).some((v) => v >= t) || a.slice(s.hi).some((v) => v < t),
      );
      expect(broken).toEqual([]);
    }
  });

  it('handles an empty array and a target past the end', () => {
    expect(runBinarySearch([], 5).at(-1)!.answer).toBe(0);
    const past = runBinarySearch([1, 2, 3], 9).at(-1)!;
    expect(past.answer).toBe(3);
    expect(past.note).toContain('past the end');
  });

  it('names the run of equal values', () => {
    const last = runBinarySearch([2, 3, 5, 6, 6, 6, 8], 6).at(-1)!;
    expect(last.answer).toBe(3);
    expect(last.note).toContain('The 6s go on to index 5');
  });
});

describe('quickselect', () => {
  it('finds the k-th largest for every k', () => {
    for (const input of INPUTS.slice(0, 200)) {
      const n = input.length;
      const want = sorted(input);
      for (let k = 1; k <= n; k++) {
        const steps = runQuickselect(input, k);
        checkSteps(steps, QUICKSELECT_CODE, n);
        const last = steps.at(-1)!;
        expect(last.kind).toBe('done');
        expect(last.answer).toBe(want[n - k]);
        expect([...valuesOf(last)].sort(ascending)).toEqual(want);
      }
    }
  });

  it('never looks at a dropped value again', () => {
    for (const input of INPUTS.slice(0, 100)) {
      if (input.length === 0) continue;
      const broken = runQuickselect(input, 1).filter((s) =>
        s.tones.some((t, i) => t === 'faded' && s.band && i >= s.band[0] && i < s.band[1]),
      );
      expect(broken).toEqual([]);
    }
  });

  it('solves the LeetCode examples', () => {
    expect(runQuickselect([3, 2, 1, 5, 6, 4], 2).at(-1)!.answer).toBe(5);
    const last = runQuickselect([3, 2, 3, 1, 2, 4, 5, 5, 6], 4).at(-1)!;
    expect(last.answer).toBe(4);
    expect(last.note).toContain('The 4th largest value is 4');
  });

  it('refuses an empty array and a k out of range', () => {
    expect(runQuickselect([], 1).at(-1)!.kind).toBe('invalid');
    expect(runQuickselect([1, 2], 3).at(-1)!.note).toContain('k must be from 1 to 2');
    expect(runQuickselect([1, 2], 0).at(-1)!.kind).toBe('invalid');
  });
});

describe('input', () => {
  it('reads commas and spaces, and explains what is wrong', () => {
    expect(parseValues('5, 3,8  -2')).toEqual({ ok: true, values: [5, 3, 8, -2] });
    expect(parseValues('5,3,')).toEqual({ ok: true, values: [5, 3] });
    expect(parseValues('')).toEqual({ ok: false, error: 'Type at least one number.' });
    const bad = parseValues('5, x');
    expect(!bad.ok && bad.error).toContain('“x” is not a whole number');
    const big = parseValues('5, 150');
    expect(!big.ok && big.error).toContain('150 is out of range');
    const many = parseValues(Array(33).fill(1).join(','));
    expect(!many.ok && many.error).toContain('Up to 32 values');
    expect(parseValues('1.5').ok).toBe(false);
  });

  it('makes presets of the right kind and size', () => {
    for (const n of [1, 2, 12, 32]) {
      expect(makePreset('sorted', n, 3)).toEqual(sorted(makePreset('sorted', n, 3)));
      expect(makePreset('reversed', n, 3)).toEqual(sorted(makePreset('reversed', n, 3)).reverse());
      expect(makePreset('random', n, 3)).toHaveLength(n);
      if (n >= 12) expect(new Set(makePreset('duplicates', n, 3)).size).toBeLessThanOrEqual(n / 2);
    }
    const s = [4, 1, 3, 3, 9];
    expect(sorted(shuffle(s, 5))).toEqual(sorted(s));
    expect(formatValues([5, -3, 8])).toBe('5,-3,8');
  });
});
