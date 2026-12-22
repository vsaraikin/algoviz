import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import { dailyTemperaturesBrute, MONOTONIC_STACK_CODE, runMonotonicStack } from './monotonicStack';
import { N_QUEENS_CODE, attacks, nQueensBrute, runNQueens } from './nQueens';
import { longestUniqueBrute, runSlidingWindow, SLIDING_WINDOW_CODE } from './slidingWindow';
import { maxAreaBrute, runTwoPointers, TWO_POINTERS_CODE } from './twoPointers';

const RUNS = 400;
const ints = (rand: () => number, n: number, max: number) =>
  Array.from({ length: n }, () => Math.floor(rand() * (max + 1)));

function linesFit(steps: { lines: number[] }[], code: readonly string[]) {
  for (const s of steps) for (const l of s.lines) expect(code[l]).toBeDefined();
}

describe('sliding window', () => {
  it('matches the O(n²) answer on random strings', () => {
    const rand = mulberry32(3);
    for (let run = 0; run < RUNS; run++) {
      const n = Math.floor(rand() * 20);
      const alphabet = 'abcdefgh'.slice(0, 1 + Math.floor(rand() * 8));
      const s = Array.from(
        { length: n },
        () => alphabet[Math.floor(rand() * alphabet.length)],
      ).join('');
      const steps = runSlidingWindow(s);
      const end = steps[steps.length - 1];
      expect(end.best, s).toBe(longestUniqueBrute(s));
      expect(end.kind).toBe('done');
      linesFit(steps, SLIDING_WINDOW_CODE);
      for (const st of steps) {
        if (st.right < st.left) continue;
        const window = s.slice(st.left, st.right + 1);
        // After a step is recorded, the window never holds a repeat.
        expect(new Set(window).size, `${s} ${st.note}`).toBe(window.length);
      }
      if (end.bestRange) {
        const [l, r] = end.bestRange;
        expect(r - l + 1).toBe(end.best);
        expect(new Set(s.slice(l, r + 1)).size).toBe(end.best);
      }
    }
  });

  it('handles the classic cases and edge cases', () => {
    const best = (s: string) => runSlidingWindow(s).at(-1)!.best;
    expect(best('abcabcbb')).toBe(3);
    expect(best('bbbbb')).toBe(1);
    expect(best('pwwkew')).toBe(3);
    expect(best('')).toBe(0);
    expect(best('a')).toBe(1);
  });

  it('tells a stale copy from a repeat', () => {
    // At index 4 'a' was seen at 0, but the window already starts at 2.
    const steps = runSlidingWindow('abbca');
    const stale = steps.find((s) => s.kind === 'stale')!;
    expect(stale.note).toMatch(/'a' was seen at 0, but the window starts at 2/);
    const repeat = steps.find((s) => s.kind === 'repeat')!;
    expect(repeat.note).toMatch(/'b' at 2 is already in the window, at 1. Move left to 2/);
  });

  it('mentions a tie only when there is one', () => {
    expect(runSlidingWindow('abcabcbb').at(-1)!.note).toMatch(/another one ties/);
    expect(runSlidingWindow('abcd').at(-1)!.note).toBe("Done: the answer is 4, from 'abcd'.");
    expect(runSlidingWindow('').at(-1)!.note).toMatch(/answer is 0/);
  });
});

describe('two pointers', () => {
  it('matches every pair on random heights', () => {
    const rand = mulberry32(11);
    for (let run = 0; run < RUNS; run++) {
      const h = ints(rand, Math.floor(rand() * 16), Math.floor(rand() * 12));
      const steps = runTwoPointers(h);
      expect(steps.at(-1)!.best, h.join()).toBe(maxAreaBrute(h));
      linesFit(steps, TWO_POINTERS_CODE);
      // The dropped bar is always the lower one, or the right one on a tie.
      for (const s of steps.filter((x) => x.kind === 'move')) {
        const other = s.moving === s.left ? s.right : s.left;
        expect(h[s.moving!]).toBeLessThanOrEqual(h[other]);
      }
    }
  });

  it('gives the LeetCode answer and survives short inputs', () => {
    expect(runTwoPointers([1, 8, 6, 2, 5, 4, 8, 3, 7]).at(-1)!.best).toBe(49);
    expect(runTwoPointers([]).at(-1)!.note).toBe('Done: the answer is 0.');
    expect(runTwoPointers([5]).at(-1)!.best).toBe(0);
    expect(runTwoPointers([1, 1]).at(-1)!.best).toBe(1);
  });

  it('never claims a narrower container holds less than zero', () => {
    const steps = runTwoPointers([0, 3, 0]);
    for (const s of steps) expect(s.note).not.toMatch(/less than 0/);
    expect(steps.find((s) => s.kind === 'move')!.note).toMatch(/height 0 holds nothing/);
  });
});

describe('monotonic stack', () => {
  it('matches the O(n²) walk on random temperatures', () => {
    const rand = mulberry32(17);
    for (let run = 0; run < RUNS; run++) {
      const t = ints(rand, Math.floor(rand() * 16), Math.floor(rand() * 10)).map((x) => 60 + x);
      const steps = runMonotonicStack(t);
      expect(steps.at(-1)!.answer, t.join()).toEqual(dailyTemperaturesBrute(t));
      linesFit(steps, MONOTONIC_STACK_CODE);
      for (const s of steps) {
        // Never warmer on top: temperatures along the stack don't go up.
        for (let k = 1; k < s.stack.length; k++)
          expect(t[s.stack[k]]).toBeLessThanOrEqual(t[s.stack[k - 1]]);
      }
    }
  });

  it('fills the LeetCode example and edge cases', () => {
    const run = (t: number[]) => runMonotonicStack(t).at(-1)!;
    expect(run([73, 74, 75, 71, 69, 72, 76, 73]).answer).toEqual([1, 1, 4, 2, 1, 1, 0, 0]);
    expect(run([]).answer).toEqual([]);
    expect(run([50]).note).toBe('Done. Day 0 never sees a warmer day, so its answer stays 0.');
    expect(run([30, 40, 50]).note).toBe(
      'Done. Day 2 never sees a warmer day, so its answer stays 0.',
    );
    expect(run([1, 2, 1, 3]).note).toBe(
      'Done. Day 3 never sees a warmer day, so its answer stays 0.',
    );
  });

  it('treats an equal day as not warmer', () => {
    const steps = runMonotonicStack([70, 70]);
    expect(steps.filter((s) => s.kind === 'pop')).toHaveLength(0);
    expect(steps[2].note).toMatch(/Day 1 \(70°\) is not warmer than day 0 \(70°\)/);
  });
});

describe('N-Queens', () => {
  it('finds the known number of solutions', () => {
    const known = [1, 0, 0, 2, 10, 4, 40, 92, 352];
    known.forEach((count, k) => {
      const n = k + 1;
      const steps = runNQueens(n);
      expect(steps.at(-1)!.found, `n = ${n}`).toBe(count);
      expect(steps.filter((s) => s.kind === 'solution')).toHaveLength(count);
    });
  });

  it('finds exactly the solutions that trying every permutation finds', () => {
    for (let n = 1; n <= 8; n++) {
      const found = runNQueens(n)
        .filter((s) => s.kind === 'solution')
        .map((s) => s.queens.join());
      expect(found).toEqual(nQueensBrute(n).map((p) => p.join()));
    }
  });

  it('keeps notes, attackers and attacked squares honest', () => {
    const steps = runNQueens(5);
    linesFit(steps, N_QUEENS_CODE);
    for (const s of steps) {
      if (s.kind === 'blocked') {
        const [r, c] = s.square!;
        const [ar, ac] = s.attacker!;
        expect(attacks(ar, ac, r, c)).toBe(true);
        expect(s.queens[ar]).toBe(ac);
        expect(s.note).toMatch(ac === c ? /its column/ : /a diagonal/);
      }
      if (s.kind === 'place') {
        const [r, c] = s.square!;
        expect(s.queens[r]).toBe(c);
        expect(s.queens.slice(0, r).every((qc, qr) => !attacks(qr, qc, r, c))).toBe(true);
      }
      s.attacked.forEach((bits, r) => {
        for (let c = 0; c < 5; c++) {
          const hit = s.queens.some((qc, qr) => qr !== r && attacks(qr, qc, r, c));
          expect(Boolean(bits & (1 << c))).toBe(hit && s.queens[r] !== c);
        }
      });
    }
  });

  it('says there is no answer when there is none', () => {
    expect(runNQueens(3).at(-1)!.note).toBe(
      'Done: there is no way to put 3 queens on a 3×3 board.',
    );
    expect(runNQueens(4).at(-1)!.note).toBe('Done: 2 solutions for 4 queens on a 4×4 board.');
  });
});
