/** 0/1 knapsack: the most value that fits in a bag, each item taken once or not at all. */
export const KNAPSACK_CODE = [
  'def knapsack(items, cap):',
  '    n = len(items)',
  '    dp = [[0] * (cap + 1) for _ in range(n + 1)]',
  '    for i in range(1, n + 1):',
  '        w, v = items[i - 1]',
  '        for c in range(cap + 1):',
  '            dp[i][c] = dp[i - 1][c]  # skip item i',
  '            if w <= c:  # or take it, if it fits',
  '                dp[i][c] = max(dp[i][c], dp[i - 1][c - w] + v)',
  '    chosen, c = [], cap  # walk back to read the items',
  '    for i in range(n, 0, -1):',
  '        if dp[i][c] != dp[i - 1][c]:',
  '            chosen.append(i - 1)',
  '            c -= items[i - 1][0]',
  '    return dp[n][cap], chosen[::-1]',
] as const;

export const MAX_ITEMS = 6;
export const MAX_CAPACITY = 12;
export const MAX_WEIGHT = 9;
export const MAX_VALUE = 99;

export interface Item {
  w: number;
  v: number;
}

export type Cell = [i: number, c: number];

export interface KnapsackRead {
  cell: Cell;
  label: string;
  value: number;
  chosen: boolean;
}

export type KnapsackKind = 'init' | 'skip' | 'choose' | 'trace' | 'done';

export interface KnapsackStep {
  kind: KnapsackKind;
  lines: number[];
  note: string;
  table: (number | null)[][];
  cell: Cell | null;
  reads: KnapsackRead[];
  formula: [string, string] | null;
  /** Walked back so far, from dp[n][cap]. */
  path: Cell[];
  /** Items (1-based, as rows) found to be in the bag so far. */
  chosen: number[];
}

const list = (xs: number[]) =>
  xs.length === 1 ? String(xs[0]) : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

export function runKnapsack(items: Item[], cap: number): KnapsackStep[] {
  const n = items.length;
  const steps: KnapsackStep[] = [];
  const table: (number | null)[][] = Array.from({ length: n + 1 }, (_, i) =>
    new Array<number | null>(cap + 1).fill(i === 0 ? 0 : null),
  );
  const dp = (i: number, c: number) => table[i][c]!;
  let path: Cell[] = [];
  let chosen: number[] = [];

  const record = (
    kind: KnapsackKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<KnapsackStep, 'cell' | 'reads' | 'formula'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      table: table.map((row) => [...row]),
      cell: extra.cell ?? null,
      reads: extra.reads ?? [],
      formula: extra.formula ?? null,
      path: [...path],
      chosen: [...chosen],
    });

  record(
    'init',
    [1, 2],
    n === 0
      ? 'There are no items, so the table is one row of 0.'
      : 'dp[i][c] will be the best value from the first i items in a bag with room c. Row 0 uses no items, so it is all 0.',
  );

  for (let i = 1; i <= n; i++) {
    const { w, v } = items[i - 1];
    for (let c = 0; c <= cap; c++) {
      const head = c === 0 ? [3, 4, 5, 6, 7] : [5, 6, 7];
      const skip = dp(i - 1, c);
      if (w > c) {
        table[i][c] = skip;
        record(
          'skip',
          head,
          `Item ${i} weighs ${w}, more than the room ${c}, so it can't go in: dp[${i}][${c}] = dp[${i - 1}][${c}] = ${skip}.`,
          {
            cell: [i, c],
            reads: [{ cell: [i - 1, c], label: 'skip', value: skip, chosen: true }],
            formula: [`dp[${i}][${c}] = dp[${i - 1}][${c}]`, `= ${skip}`],
          },
        );
        continue;
      }
      const base = dp(i - 1, c - w);
      const take = base + v;
      const best = Math.max(skip, take);
      table[i][c] = best;
      const verdict =
        take > skip
          ? `Taking it wins: ${take}.`
          : take === skip
            ? `Both give ${take}.`
            : `Skipping it wins: ${skip}.`;
      record(
        'choose',
        [...head, 8],
        `Skip item ${i}: ${skip}. Take it: the best for room ${c} − ${w} = ${c - w} without it is ${base}, plus ${v} makes ${take}. ${verdict}`,
        {
          cell: [i, c],
          reads: [
            { cell: [i - 1, c], label: 'skip', value: skip, chosen: take <= skip },
            { cell: [i - 1, c - w], label: `take +${v}`, value: base, chosen: take > skip },
          ],
          formula: [
            `dp[${i}][${c}] = max(dp[${i - 1}][${c}], dp[${i - 1}][${c - w}] + ${v})`,
            `= max(${skip}, ${base} + ${v}) = ${best}`,
          ],
        },
      );
    }
  }

  const total = dp(n, cap);
  path = [[n, cap]];
  record(
    'trace',
    [9],
    `The answer is dp[${n}][${cap}] = ${total}. Walk back up the rows to see which items made it.`,
  );

  let c = cap;
  for (let i = n; i >= 1; i--) {
    const here = dp(i, c);
    const above = dp(i - 1, c);
    if (here !== above) {
      const w = items[i - 1].w;
      chosen = [i, ...chosen];
      path = [...path, [i - 1, c - w]];
      record(
        'trace',
        [10, 11, 12, 13],
        `dp[${i}][${c}] = ${here} but dp[${i - 1}][${c}] = ${above}, so item ${i} made the difference: it is in the bag. Room left: ${c} − ${w} = ${c - w}.`,
      );
      c -= w;
    } else {
      path = [...path, [i - 1, c]];
      record(
        'trace',
        [10, 11],
        `dp[${i}][${c}] = dp[${i - 1}][${c}] = ${here}, so the same value is possible without item ${i}. Leave it out; the room stays ${c}.`,
      );
    }
  }

  const weight = chosen.reduce((s, i) => s + items[i - 1].w, 0);
  record(
    'done',
    n === 0 ? [10, 14] : [14],
    chosen.length === 0
      ? n === 0
        ? 'Done: with no items the best value is 0.'
        : items.some((it) => it.w <= cap)
          ? 'Done: the best value is 0, because the items that fit are worth nothing.'
          : `Done: no item fits in room ${cap}, so the best value is 0.`
      : `Done: take item${chosen.length === 1 ? '' : 's'} ${list(chosen)}. ${chosen.length === 1 ? 'It weighs' : 'They weigh'} ${weight} of the ${cap} allowed and ${chosen.length === 1 ? 'is' : 'are'} worth ${total}.`,
  );
  return steps;
}

/** Every subset, the slow way. */
export function knapsackBrute(items: Item[], cap: number): number {
  let best = 0;
  for (let mask = 0; mask < 1 << items.length; mask++) {
    let w = 0;
    let v = 0;
    items.forEach((it, k) => {
      if (mask & (1 << k)) {
        w += it.w;
        v += it.v;
      }
    });
    if (w <= cap) best = Math.max(best, v);
  }
  return best;
}
