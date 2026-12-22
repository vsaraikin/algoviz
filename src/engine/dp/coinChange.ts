/** LeetCode 322. Coin change: the fewest coins that add up to an amount, or -1. */
export const COIN_CHANGE_CODE = [
  'def coin_change(coins, amount):',
  '    dp = [0] + [inf] * amount  # fewest coins for each sum',
  '    for a in range(1, amount + 1):',
  '        for c in coins:',
  '            if c <= a:',
  '                dp[a] = min(dp[a], dp[a - c] + 1)',
  '    if dp[amount] == inf:',
  '        return -1',
  '    used, a = [], amount  # walk back to read the coins',
  '    while a > 0:',
  '        c = next(c for c in coins if c <= a and dp[a - c] + 1 == dp[a])',
  '        used.append(c)',
  '        a -= c',
  '    return dp[amount], used',
] as const;

export const MAX_COINS = 6;
export const MAX_COIN = 50;
export const MAX_AMOUNT = 40;

export interface CoinRead {
  /** The smaller sum it reads. */
  at: number;
  coin: number;
  value: number;
  chosen: boolean;
}

export type CoinKind = 'init' | 'cell' | 'stuck' | 'impossible' | 'trace' | 'done';

export interface CoinStep {
  kind: CoinKind;
  lines: number[];
  note: string;
  /** dp[a]; null where it is not filled yet, Infinity where it can't be made (yet). */
  table: (number | null)[];
  cell: number | null;
  reads: CoinRead[];
  /** Coins too big for this sum. */
  tooBig: number[];
  formula: [string, string] | null;
  /** dp[0..upTo] are final. */
  upTo: number;
  /** Sums walked back through so far, from the amount down. */
  path: number[];
  /** Coins read on the walk back, in order. */
  used: number[];
}

export const showCount = (v: number) => (v === Infinity ? '∞' : String(v));
const list = (xs: (string | number)[]) =>
  xs.length === 1 ? String(xs[0]) : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

export function runCoinChange(coins: number[], amount: number): CoinStep[] {
  const steps: CoinStep[] = [];
  const table: (number | null)[] = Array.from({ length: amount + 1 }, (_, a) =>
    a === 0 ? 0 : Infinity,
  );
  const dp = (a: number) => table[a]!;
  let path: number[] = [];
  let used: number[] = [];
  let upTo = 0;

  const record = (
    kind: CoinKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<CoinStep, 'cell' | 'reads' | 'tooBig' | 'formula'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      table: [...table],
      cell: extra.cell ?? null,
      reads: extra.reads ?? [],
      tooBig: extra.tooBig ?? [],
      formula: extra.formula ?? null,
      upTo,
      path: [...path],
      used: [...used],
    });

  record(
    'init',
    [1],
    amount === 0
      ? 'The amount is 0, so no coins are needed: dp[0] = 0.'
      : `dp[a] will be the fewest coins that add up to a. dp[0] = 0, and every other sum starts at ∞, meaning no way to make it yet.`,
  );

  for (let a = 1; a <= amount; a++) {
    upTo = a;
    const fit = coins.filter((c) => c <= a);
    const tooBig = coins.filter((c) => c > a);
    if (fit.length === 0) {
      record('stuck', [2, 3, 4], `Every coin is bigger than ${a}, so dp[${a}] stays ∞.`, {
        cell: a,
        tooBig,
      });
      continue;
    }
    // Python keeps the old value on a tie, so the first coin that reaches the minimum wins.
    let best = Infinity;
    let via: number | null = null;
    for (const c of fit) {
      if (dp(a - c) + 1 < best) {
        best = dp(a - c) + 1;
        via = c;
      }
    }
    table[a] = best;
    const reads = fit.map((c): CoinRead => ({
      at: a - c,
      coin: c,
      value: dp(a - c),
      chosen: c === via,
    }));
    const formula: [string, string] = [
      `dp[${a}] = min(${fit.map((c) => `dp[${a - c}] + 1`).join(', ')})`,
      `= min(${fit.map((c) => showCount(dp(a - c) + 1)).join(', ')}) = ${showCount(best)}`,
    ];
    const big = tooBig.length
      ? ` Coin${tooBig.length === 1 ? '' : 's'} ${list(tooBig)} ${tooBig.length === 1 ? 'is' : 'are'} too big.`
      : '';
    if (via === null) {
      record(
        'stuck',
        [2, 3, 4, 5],
        `${list(fit.map((c) => `dp[${a - c}]`))} ${fit.length === 1 ? 'is' : fit.length === 2 ? 'are both' : 'are all'} ∞, so no last coin leads to ${a}: dp[${a}] stays ∞.${big}`,
        { cell: a, reads, tooBig, formula },
      );
      continue;
    }
    record(
      'cell',
      [2, 3, 4, 5],
      `Try each coin as the last one. Coin ${via} after dp[${a - via}] = ${dp(a - via)} coins gives ${best}, and no coin does better, so dp[${a}] = ${best}.${big}`,
      { cell: a, reads, tooBig, formula },
    );
  }

  if (dp(amount) === Infinity) {
    record(
      'impossible',
      [6, 7],
      `dp[${amount}] is still ∞: no mix of coins ${list(coins)} adds up to ${amount}. Return −1.`,
    );
    return steps;
  }

  if (amount > 0) {
    path = [amount];
    record(
      'trace',
      [6, 8],
      `The answer is dp[${amount}] = ${dp(amount)}. Walk back from ${amount}: at each sum, find a coin that leads to a sum that needs one coin less.`,
    );
  }
  let a = amount;
  while (a > 0) {
    const c = coins.find((c) => c <= a && dp(a - c) + 1 === dp(a))!;
    used = [...used, c];
    path = [...path, a - c];
    record(
      'trace',
      [9, 10, 11, 12],
      `At ${a}, coin ${c} works: dp[${a - c}] + 1 = ${dp(a - c)} + 1 = ${dp(a)}. ${a - c} left.`,
    );
    a -= c;
  }

  record(
    'done',
    amount === 0 ? [6, 8, 9, 13] : [9, 13],
    amount === 0
      ? 'Done: 0 needs no coins.'
      : `Done: ${amount} = ${used.join(' + ')}, ${used.length} coin${used.length === 1 ? '' : 's'}.`,
  );
  return steps;
}

/** Breadth-first search over sums: the first time the amount is reached is with the fewest coins. */
export function coinChangeBfs(coins: number[], amount: number): number {
  if (amount === 0) return 0;
  const seen = new Set([0]);
  let level = [0];
  for (let k = 1; level.length > 0; k++) {
    const next: number[] = [];
    for (const s of level)
      for (const c of coins) {
        const t = s + c;
        if (t === amount) return k;
        if (t < amount && !seen.has(t)) {
          seen.add(t);
          next.push(t);
        }
      }
    level = next;
  }
  return -1;
}
