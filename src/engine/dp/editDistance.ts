/** LeetCode 72. Edit distance: the fewest inserts, deletes and replaces that turn one word into another. */
export const EDIT_DISTANCE_CODE = [
  'def min_distance(a, b):',
  '    m, n = len(a), len(b)',
  '    dp = [[0] * (n + 1) for _ in range(m + 1)]',
  '    for i in range(m + 1):',
  '        dp[i][0] = i  # delete all i letters',
  '    for j in range(n + 1):',
  '        dp[0][j] = j  # insert all j letters',
  '    for i in range(1, m + 1):',
  '        for j in range(1, n + 1):',
  '            if a[i - 1] == b[j - 1]:',
  '                dp[i][j] = dp[i - 1][j - 1]',
  '            else:',
  '                dp[i][j] = 1 + min(dp[i - 1][j],      # delete',
  '                                   dp[i][j - 1],      # insert',
  '                                   dp[i - 1][j - 1])  # replace',
  '    i, j, edits = m, n, []  # walk back to read the edits',
  '    while i > 0 or j > 0:',
  '        if i and j and a[i - 1] == b[j - 1]:',
  '            i, j = i - 1, j - 1  # keep',
  '        elif i and j and dp[i][j] == dp[i - 1][j - 1] + 1:',
  "            edits.append(('replace', a[i - 1], b[j - 1]))",
  '            i, j = i - 1, j - 1',
  '        elif i and dp[i][j] == dp[i - 1][j] + 1:',
  "            edits.append(('delete', a[i - 1]))",
  '            i -= 1',
  '        else:',
  "            edits.append(('insert', b[j - 1]))",
  '            j -= 1',
  '    return dp[m][n], edits[::-1]',
] as const;

export const MAX_WORD = 9;

export type EditOp = 'keep' | 'replace' | 'delete' | 'insert';
export type Cell = [i: number, j: number];

export interface Edit {
  op: EditOp;
  /** The letter of a it touches, for keep, replace and delete. */
  from: string | null;
  /** The letter of b it puts in place, for keep, replace and insert. */
  to: string | null;
}

export interface Read {
  cell: Cell;
  /** What taking this neighbour means. */
  label: string;
  value: number;
  chosen: boolean;
}

export type EditKind = 'init' | 'base' | 'match' | 'cell' | 'trace' | 'done';

export interface EditStep {
  kind: EditKind;
  lines: number[];
  note: string;
  /** dp[i][j], null where it is not filled yet. */
  table: (number | null)[][];
  /** The cell filled on this step. */
  cell: Cell | null;
  /** Cells filled together on a base step. */
  fresh: Cell[];
  reads: Read[];
  /** The rule with names, then with numbers. */
  formula: [string, string] | null;
  /** Walked back so far, from dp[m][n]. */
  path: Cell[];
  /** The edits read so far, in the order they apply to a, left to right. */
  edits: Edit[];
}

const q = (ch: string) => `'${ch}'`;
const word = (w: string) => (w ? `'${w}'` : 'the empty word');
const plural = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;

export function describeEdit(e: Edit): string {
  if (e.op === 'keep') return `keep ${q(e.from!)}`;
  if (e.op === 'replace') return `replace ${q(e.from!)} with ${q(e.to!)}`;
  if (e.op === 'delete') return `delete ${q(e.from!)}`;
  return `insert ${q(e.to!)}`;
}

export function runEditDistance(a: string, b: string): EditStep[] {
  const A = [...a];
  const B = [...b];
  const m = A.length;
  const n = B.length;
  const steps: EditStep[] = [];
  const table: (number | null)[][] = Array.from({ length: m + 1 }, () =>
    new Array<number | null>(n + 1).fill(null),
  );
  const dp = (i: number, j: number) => table[i][j]!;
  let path: Cell[] = [];
  let edits: Edit[] = [];

  const record = (
    kind: EditKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<EditStep, 'cell' | 'fresh' | 'reads' | 'formula'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      table: table.map((row) => [...row]),
      cell: extra.cell ?? null,
      fresh: extra.fresh ?? [],
      reads: extra.reads ?? [],
      formula: extra.formula ?? null,
      path: [...path],
      edits: [...edits],
    });

  record(
    'init',
    [1, 2],
    `dp[i][j] will be the fewest edits that turn the first i letters of ${word(a)} into the first j letters of ${word(b)}.`,
  );

  for (let i = 0; i <= m; i++) table[i][0] = i;
  record(
    'base',
    [3, 4],
    m === 0
      ? `${word(a)} has no letters, so the column has one cell: dp[0][0] = 0.`
      : `Turning the first i letters of ${word(a)} into the empty word takes i deletes, so dp[i][0] = i.`,
    { fresh: Array.from({ length: m + 1 }, (_, i): Cell => [i, 0]) },
  );
  for (let j = 0; j <= n; j++) table[0][j] = j;
  record(
    'base',
    [5, 6],
    n === 0
      ? `${word(b)} has no letters, so the row has one cell: dp[0][0] = 0.`
      : `Building the first j letters of ${word(b)} from nothing takes j inserts, so dp[0][j] = j.`,
    { fresh: Array.from({ length: n + 1 }, (_, j): Cell => [0, j]) },
  );

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const loop = j === 1 ? [7, 8, 9] : [8, 9];
      const x = A[i - 1];
      const y = B[j - 1];
      if (x === y) {
        table[i][j] = dp(i - 1, j - 1);
        record(
          'match',
          [...loop, 10],
          `${q(x)} = ${q(y)}, so this letter needs no edit: dp[${i}][${j}] = dp[${i - 1}][${j - 1}] = ${dp(i, j)}.`,
          {
            cell: [i, j],
            reads: [{ cell: [i - 1, j - 1], label: 'keep', value: dp(i - 1, j - 1), chosen: true }],
            formula: [`dp[${i}][${j}] = dp[${i - 1}][${j - 1}]`, `= ${dp(i, j)}`],
          },
        );
        continue;
      }
      const del = dp(i - 1, j);
      const ins = dp(i, j - 1);
      const rep = dp(i - 1, j - 1);
      const low = Math.min(del, ins, rep);
      table[i][j] = 1 + low;
      // The same order the walk back prefers, so the solid arrow is the one it follows.
      const pick: EditOp = rep === low ? 'replace' : del === low ? 'delete' : 'insert';
      const how =
        pick === 'replace'
          ? `replacing ${q(x)} with ${q(y)}`
          : pick === 'delete'
            ? `deleting ${q(x)}`
            : `inserting ${q(y)}`;
      record(
        'cell',
        [...loop, 11, 12, 13, 14],
        `${q(x)} ≠ ${q(y)}, so take the cheapest of the three cells it reads and add one edit: ${how} costs ${low} + 1 = ${low + 1}.`,
        {
          cell: [i, j],
          reads: [
            { cell: [i - 1, j], label: 'delete', value: del, chosen: pick === 'delete' },
            { cell: [i, j - 1], label: 'insert', value: ins, chosen: pick === 'insert' },
            { cell: [i - 1, j - 1], label: 'replace', value: rep, chosen: pick === 'replace' },
          ],
          formula: [
            `dp[${i}][${j}] = 1 + min(dp[${i - 1}][${j}], dp[${i}][${j - 1}], dp[${i - 1}][${j - 1}])`,
            `= 1 + min(${del}, ${ins}, ${rep}) = ${low + 1}`,
          ],
        },
      );
    }
  }

  const total = dp(m, n);
  path = [[m, n]];
  record(
    'trace',
    [15],
    total === 0
      ? `The words are the same, so dp[${m}][${n}] = 0. Walk back anyway to line the letters up.`
      : `The answer is dp[${m}][${n}] = ${total}. Walk back from it to see which edits it used.`,
  );

  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const here = dp(i, j);
    let op: EditOp;
    let lines: number[];
    let note: string;
    if (i && j && A[i - 1] === B[j - 1]) {
      op = 'keep';
      lines = [16, 17, 18];
      note = `${q(A[i - 1])} = ${q(B[j - 1])}: keep it and go up and left to dp[${i - 1}][${j - 1}].`;
    } else if (i && j && here === dp(i - 1, j - 1) + 1) {
      op = 'replace';
      lines = [16, 17, 19, 20, 21];
      note = `dp[${i}][${j}] = ${here} is dp[${i - 1}][${j - 1}] + 1: replace ${q(A[i - 1])} with ${q(B[j - 1])}.`;
    } else if (i && here === dp(i - 1, j) + 1) {
      op = 'delete';
      lines = [16, 17, 19, 22, 23, 24];
      note = `dp[${i}][${j}] = ${here} is dp[${i - 1}][${j}] + 1, the cell above: delete ${q(A[i - 1])}.`;
    } else {
      op = 'insert';
      lines = [16, 17, 19, 22, 25, 26, 27];
      note = `dp[${i}][${j}] = ${here} is dp[${i}][${j - 1}] + 1, the cell to the left: insert ${q(B[j - 1])}.`;
    }
    const from = op === 'insert' ? null : A[i - 1];
    const to = op === 'delete' ? null : B[j - 1];
    edits = [{ op, from, to }, ...edits];
    if (op !== 'insert') i--;
    if (op !== 'delete') j--;
    path = [...path, [i, j]];
    record('trace', lines, note);
  }

  const changes = edits.filter((e) => e.op !== 'keep');
  record(
    'done',
    [16, 28],
    total === 0
      ? `Done: ${word(a)} and ${word(b)} are the same word, so 0 edits.`
      : `Done: ${plural(total, 'edit')} turn ${word(a)} into ${word(b)}: ${changes.map(describeEdit).join(', ')}.`,
  );
  return steps;
}

/** Applies the edits to a, to check that they really make b. */
export function applyEdits(a: string, edits: Edit[]): string {
  const A = [...a];
  let at = 0;
  let out = '';
  for (const e of edits) {
    if (e.op === 'insert') out += e.to;
    else {
      if (A[at] !== e.from) throw new Error(`expected ${e.from} at ${at}, found ${A[at]}`);
      if (e.op !== 'delete') out += e.to;
      at++;
    }
  }
  if (at !== A.length) throw new Error('edits leave letters of a untouched');
  return out;
}

/** The textbook recursion with a memo, for checking the table. */
export function editDistanceMemo(a: string, b: string): number {
  const A = [...a];
  const B = [...b];
  const memo = new Map<string, number>();
  const go = (i: number, j: number): number => {
    if (i === A.length) return B.length - j;
    if (j === B.length) return A.length - i;
    const key = `${i},${j}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const r =
      A[i] === B[j] ? go(i + 1, j + 1) : 1 + Math.min(go(i + 1, j), go(i, j + 1), go(i + 1, j + 1));
    memo.set(key, r);
    return r;
  };
  return go(0, 0);
}
