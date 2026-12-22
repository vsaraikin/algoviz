/** LeetCode 51. N-Queens: every way to put n queens on an n×n board so that none attack another. */
export const N_QUEENS_CODE = [
  'def solve_n_queens(n):',
  '    cols, diag, anti = set(), set(), set()',
  '    queens, solutions = [], []',
  '    def place(row):',
  '        if row == n:',
  '            solutions.append(queens[:])',
  '            return',
  '        for col in range(n):',
  '            if col in cols or row - col in diag or row + col in anti:',
  '                continue',
  '            queens.append(col)',
  '            cols.add(col); diag.add(row - col); anti.add(row + col)',
  '            place(row + 1)',
  '            queens.pop()',
  '            cols.remove(col); diag.remove(row - col); anti.remove(row + col)',
  '    place(0)',
  '    return solutions',
] as const;

export const MIN_QUEENS = 4;
export const MAX_QUEENS = 8;

export type QueensKind = 'init' | 'blocked' | 'place' | 'solution' | 'remove' | 'done';

export interface QueensStep {
  kind: QueensKind;
  lines: number[];
  note: string;
  /** Column of the queen in each row, from row 0 down. */
  queens: number[];
  /** The square looked at on this step, if any. */
  square: [row: number, col: number] | null;
  /** The queen that attacks `square` on a blocked step. */
  attacker: [row: number, col: number] | null;
  /** Bit c of attacked[r] is set when a placed queen attacks row r, column c. */
  attacked: number[];
  /** Solutions found so far. */
  found: number;
  /** The solutions found so far, newest last. */
  latest: number[] | null;
}

export function attacks(r1: number, c1: number, r2: number, c2: number): boolean {
  return c1 === c2 || r1 - c1 === r2 - c2 || r1 + c1 === r2 + c2;
}

function attackedSquares(n: number, queens: number[]): number[] {
  const rows: number[] = [];
  for (let r = 0; r < n; r++) {
    let bits = 0;
    for (let c = 0; c < n; c++)
      if (queens[r] !== c && queens.some((qc, qr) => attacks(qr, qc, r, c))) bits |= 1 << c;
    rows.push(bits);
  }
  return rows;
}

const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;

/** Backtracking, recorded one square at a time. */
export function runNQueens(n: number): QueensStep[] {
  const steps: QueensStep[] = [];
  const queens: number[] = [];
  let found = 0;
  let latest: number[] | null = null;
  let attacked = attackedSquares(n, queens);

  const record = (
    kind: QueensKind,
    lines: number[],
    note: string,
    square: [number, number] | null = null,
    attacker: [number, number] | null = null,
  ) =>
    steps.push({
      kind,
      lines,
      note,
      queens: [...queens],
      square,
      attacker,
      attacked,
      found,
      latest,
    });

  record(
    'init',
    [1, 2, 15],
    `Put one queen in each row, from the top down. A queen attacks its column and both diagonals, so each new queen must stay off those of the queens above it.`,
  );

  const place = (row: number) => {
    if (row === n) {
      found++;
      latest = [...queens];
      record(
        'solution',
        [4, 5, 6],
        `All ${n} rows have a queen and none attack each other: solution ${found}. Go back up and look for more.`,
      );
      return;
    }
    for (let col = 0; col < n; col++) {
      const by = queens.findIndex((qc, qr) => attacks(qr, qc, row, col));
      if (by !== -1) {
        const along = queens[by] === col ? 'its column' : 'a diagonal';
        record(
          'blocked',
          [7, 8, 9],
          `Row ${row}, column ${col} is attacked by the queen at row ${by}, column ${queens[by]}, along ${along}. Skip it.`,
          [row, col],
          [by, queens[by]],
        );
        continue;
      }
      queens.push(col);
      attacked = attackedSquares(n, queens);
      record(
        'place',
        [7, 8, 10, 11, 12],
        row === n - 1
          ? `Row ${row}, column ${col} is safe. Place a queen there. That was the last row.`
          : `Row ${row}, column ${col} is safe. Place a queen there and go down to row ${row + 1}.`,
        [row, col],
      );
      place(row + 1);
      queens.pop();
      attacked = attackedSquares(n, queens);
      const why = row + 1 === n ? '' : `Row ${row + 1} has no columns left to try. `;
      const then =
        col === n - 1
          ? `That was the last column in row ${row}.`
          : `Try the next column in row ${row}.`;
      record('remove', [13, 14], `${why}Take the queen off row ${row}, column ${col}. ${then}`, [
        row,
        col,
      ]);
    }
  };
  place(0);

  record(
    'done',
    [16],
    found === 0
      ? `Done: there is no way to put ${n} queens on a ${n}×${n} board.`
      : `Done: ${plural(found, 'solution')} for ${n} queens on a ${n}×${n} board.`,
  );
  return steps;
}

/** Every permutation of columns, the slow way: one queen per row and column, then check diagonals. */
export function nQueensBrute(n: number): number[][] {
  const out: number[][] = [];
  const perm: number[] = [];
  const used = new Array<boolean>(n).fill(false);
  const go = () => {
    if (perm.length === n) {
      const ok = perm.every((c, r) =>
        perm.every((c2, r2) => r2 <= r || Math.abs(c - c2) !== r2 - r),
      );
      if (ok) out.push([...perm]);
      return;
    }
    for (let c = 0; c < n; c++) {
      if (used[c]) continue;
      used[c] = true;
      perm.push(c);
      go();
      perm.pop();
      used[c] = false;
    }
  };
  go();
  return out;
}
