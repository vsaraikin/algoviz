import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import { COIN_CHANGE_CODE, coinChangeBfs, runCoinChange } from './coinChange';
import { applyEdits, EDIT_DISTANCE_CODE, editDistanceMemo, runEditDistance } from './editDistance';
import { KNAPSACK_CODE, knapsackBrute, runKnapsack, type Item } from './knapsack';

const RUNS = 400;

function linesFit(steps: { lines: number[] }[], code: readonly string[]) {
  for (const s of steps) for (const l of s.lines) expect(code[l]).toBeDefined();
}

describe('edit distance', () => {
  const word = (rand: () => number) => {
    const alphabet = 'abcde'.slice(0, 1 + Math.floor(rand() * 5));
    return Array.from(
      { length: Math.floor(rand() * 9) },
      () => alphabet[Math.floor(rand() * alphabet.length)],
    ).join('');
  };

  it('matches the recursion with a memo, and the edits really make the second word', () => {
    const rand = mulberry32(5);
    for (let run = 0; run < RUNS; run++) {
      const a = word(rand);
      const b = word(rand);
      const steps = runEditDistance(a, b);
      const end = steps.at(-1)!;
      const total = end.table[a.length][b.length];
      expect(total, `${a} → ${b}`).toBe(editDistanceMemo(a, b));
      expect(applyEdits(a, end.edits)).toBe(b);
      expect(end.edits.filter((e) => e.op !== 'keep')).toHaveLength(total!);
      expect(end.path.at(-1)).toEqual([0, 0]);
      linesFit(steps, EDIT_DISTANCE_CODE);
      for (const s of steps) {
        if (!s.cell) continue;
        // The chosen read plus its cost gives the cell.
        const chosen = s.reads.filter((r) => r.chosen);
        expect(chosen).toHaveLength(1);
        const [i, j] = s.cell;
        expect(s.table[i][j]).toBe(chosen[0].value + (s.kind === 'match' ? 0 : 1));
        // Every cell it reads is already filled.
        for (const r of s.reads) expect(s.table[r.cell[0]][r.cell[1]]).toBe(r.value);
      }
    }
  });

  it('gives the LeetCode answers and handles empty words', () => {
    const total = (a: string, b: string) => runEditDistance(a, b).at(-1)!.table[a.length][b.length];
    expect(total('horse', 'ros')).toBe(3);
    expect(total('intention', 'execution')).toBe(5);
    expect(total('', '')).toBe(0);
    expect(total('abc', '')).toBe(3);
    expect(total('', 'ab')).toBe(2);
    expect(runEditDistance('', '').at(-1)!.note).toMatch(/same word, so 0 edits/);
    expect(runEditDistance('abc', '').at(-1)!.note).toBe(
      "Done: 3 edits turn 'abc' into the empty word: delete 'a', delete 'b', delete 'c'.",
    );
  });

  it('names the edits of horse → ros', () => {
    expect(runEditDistance('horse', 'ros').at(-1)!.note).toBe(
      "Done: 3 edits turn 'horse' into 'ros': replace 'h' with 'r', delete 'r', delete 'e'.",
    );
  });
});

describe('0/1 knapsack', () => {
  it('matches trying every subset, and the chosen items fit and add up', () => {
    const rand = mulberry32(7);
    for (let run = 0; run < RUNS; run++) {
      const items: Item[] = Array.from({ length: Math.floor(rand() * 7) }, () => ({
        w: 1 + Math.floor(rand() * 9),
        v: 1 + Math.floor(rand() * 20),
      }));
      const cap = Math.floor(rand() * 13);
      const steps = runKnapsack(items, cap);
      const end = steps.at(-1)!;
      const best = end.table[items.length][cap]!;
      expect(best, JSON.stringify({ items, cap })).toBe(knapsackBrute(items, cap));
      const weight = end.chosen.reduce((s, i) => s + items[i - 1].w, 0);
      const value = end.chosen.reduce((s, i) => s + items[i - 1].v, 0);
      expect(weight).toBeLessThanOrEqual(cap);
      expect(value).toBe(best);
      linesFit(steps, KNAPSACK_CODE);
      for (const s of steps) {
        if (!s.cell) continue;
        const [i, c] = s.cell;
        const chosen = s.reads.find((r) => r.chosen)!;
        const bonus = chosen.label === 'skip' ? 0 : items[i - 1].v;
        expect(s.table[i][c]).toBe(chosen.value + bonus);
      }
    }
  });

  it('shows why greedy by value per weight fails', () => {
    const items = [
      { w: 6, v: 30 },
      { w: 5, v: 20 },
      { w: 5, v: 20 },
    ];
    const end = runKnapsack(items, 10).at(-1)!;
    expect(end.chosen).toEqual([2, 3]);
    expect(end.note).toBe(
      'Done: take items 2 and 3. They weigh 10 of the 10 allowed and are worth 40.',
    );
  });

  it('handles no items and nothing that fits', () => {
    expect(runKnapsack([], 5).at(-1)!.note).toBe('Done: with no items the best value is 0.');
    expect(runKnapsack([{ w: 3, v: 5 }], 2).at(-1)!.note).toBe(
      'Done: no item fits in room 2, so the best value is 0.',
    );
    expect(runKnapsack([{ w: 3, v: 5 }], 0).at(-1)!.table).toEqual([[0], [0]]);
  });
});

describe('coin change', () => {
  it('matches breadth-first search on random coins', () => {
    const rand = mulberry32(13);
    for (let run = 0; run < RUNS; run++) {
      const coins = [
        ...new Set(
          Array.from({ length: 1 + Math.floor(rand() * 4) }, () => 1 + Math.floor(rand() * 12)),
        ),
      ];
      const amount = Math.floor(rand() * 41);
      const steps = runCoinChange(coins, amount);
      const end = steps.at(-1)!;
      const expected = coinChangeBfs(coins, amount);
      linesFit(steps, COIN_CHANGE_CODE);
      if (expected === -1) {
        expect(end.kind, `${coins} ${amount}`).toBe('impossible');
        expect(end.note).toMatch(/Return −1/);
      } else {
        expect(end.kind).toBe('done');
        expect(end.used).toHaveLength(expected);
        expect(end.used.reduce((s, c) => s + c, 0)).toBe(amount);
        expect(end.table[amount]).toBe(expected);
      }
      for (const s of steps.filter((x) => x.kind === 'cell'))
        expect(s.table[s.cell!]).toBe(s.reads.find((r) => r.chosen)!.value + 1);
    }
  });

  it('gives the LeetCode answers', () => {
    const end = (coins: number[], amount: number) => runCoinChange(coins, amount).at(-1)!;
    expect(end([1, 2, 5], 11).note).toBe('Done: 11 = 1 + 5 + 5, 3 coins.');
    expect(end([2], 3).kind).toBe('impossible');
    expect(end([1], 0).note).toBe('Done: 0 needs no coins.');
  });

  it('says why a sum stays out of reach', () => {
    const steps = runCoinChange([4, 6], 7);
    expect(steps[1].note).toBe('Every coin is bigger than 1, so dp[1] stays ∞.');
    expect(steps.find((s) => s.cell === 5)!.note).toMatch(
      /^dp\[1\] is ∞, so no last coin leads to 5/,
    );
    expect(steps.find((s) => s.cell === 7)!.note).toMatch(/^dp\[3\] and dp\[1\] are both ∞/);
    expect(steps.at(-1)!.note).toBe(
      'dp[7] is still ∞: no mix of coins 4 and 6 adds up to 7. Return −1.',
    );
  });
});
