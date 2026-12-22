import type { SimInstruction, SimOutcome, SimState, SimThreadState } from './sim';
import { lineOf, type ConcurrentAlgorithm, type ConcurrentVariant } from './variant';
import type { OpKind } from '@/engine/queue/types';

export interface SeqThread extends SimThreadState {
  /** The reader's private copies. Null until read in the current attempt. */
  s1: number | null;
  a: number | null;
  b: number | null;
  s2: number | null;
  /** Attempts thrown away so far. */
  retries: number;
}

export interface SeqViolation {
  text: string;
  by: number;
  a: number;
  b: number;
}

export interface Returned {
  by: number;
  a: number;
  b: number;
}

export interface SeqState extends SimState {
  seq: number;
  x: number;
  y: number;
  threads: SeqThread[];
  /** Every pair a reader has returned, oldest first. */
  returned: Returned[];
  violations: SeqViolation[];
}

export type SeqTouched = 'seq' | 'x' | 'y';

type Instruction = SimInstruction<SeqState, OpKind, SeqTouched>;

const THREADS = [
  { name: 'W', role: 'writer', side: 'left' },
  { name: 'R1', role: 'reader', side: 'right' },
  { name: 'R2', role: 'reader', side: 'right' },
] as const;
const name = (t: number) => THREADS[t].name;

interface Options {
  /** The writer makes seq odd before writing and even after. Broken: one bump, at the end. */
  twoBumps: boolean;
  /** The reader retries at once when seq is odd. */
  oddCheck: boolean;
  /** The reader reads seq again after copying and compares. */
  secondCheck: boolean;
}

const writerCode = (o: Options) =>
  o.twoBumps
    ? [
        'void write(int v) {  // one writer',
        '  unsigned s = seq.load(relaxed);',
        '  seq.store(s + 1, relaxed);  // odd: busy',
        '  std::atomic_thread_fence(release);',
        '  x.store(v, relaxed);',
        '  y.store(v, relaxed);',
        '  seq.store(s + 2, release);  // even: done',
        '}',
      ]
    : [
        'void write(int v) {  // one writer',
        '  unsigned s = seq.load(relaxed);',
        '  x.store(v, relaxed);',
        '  y.store(v, relaxed);',
        '  seq.store(s + 2, release);  // the only bump',
        '}',
      ];

const readerCode = (o: Options) => [
  'std::pair<int, int> read() {  // any reader',
  '  for (;;) {',
  '    unsigned s1 = seq.load(acquire);',
  ...(o.oddCheck ? ['    if (s1 & 1) continue;  // a write is going on'] : []),
  '    int a = x.load(relaxed);',
  '    int b = y.load(relaxed);',
  ...(o.secondCheck
    ? [
        '    std::atomic_thread_fence(acquire);',
        '    unsigned s2 = seq.load(relaxed);',
        '    if (s1 == s2) return {a, b};',
      ]
    : ['    return {a, b};  // seq is not read again']),
  '  }',
  '}',
];

const codeFor = (o: Options) => [
  'std::atomic<unsigned> seq{0};',
  'std::atomic<int> x{0}, y{0};  // always equal',
  ' ',
  ...writerCode(o),
  ' ',
  ...readerCode(o),
];

const outcome = (
  kind: OpKind,
  goto: number,
  touched: SeqTouched,
  note: string,
  lines?: number[],
): SimOutcome<OpKind, SeqTouched> => ({ kind, goto, touched, note, lines });

/** The writer has started the current write and not finished it. */
const writerBusy = (s: SeqState) => s.threads[0].pc > 0;

function writerProgram(o: Options, code: readonly string[]): Instruction[] {
  const at = (text: string) => lineOf(code, text);
  const value = (s: SeqState) => s.threads[0].completed + 1;

  const writeX: Instruction = {
    label: 'Write x',
    lines: o.twoBumps ? [at('x.store')] : [at('unsigned s = '), at('x.store')],
    run(s, t) {
      const v = value(s);
      s.x = v;
      return outcome(
        'write',
        o.twoBumps ? 2 : 1,
        'x',
        o.twoBumps
          ? `${name(t)} writes x = ${v}. y still holds ${s.y}, so for now the two don't match.`
          : `${name(t)} writes x = ${v}. seq is still ${s.seq}, an even number, so readers can't tell that a write has started.`,
      );
    },
  };
  const writeY: Instruction = {
    label: 'Write y',
    lines: [at('y.store')],
    run(s, t) {
      const v = value(s);
      s.y = v;
      return outcome(
        'write',
        o.twoBumps ? 3 : 2,
        'y',
        o.twoBumps
          ? `${name(t)} writes y = ${v}. The fields match again, but seq is still ${s.seq}, odd, so readers keep away.`
          : `${name(t)} writes y = ${v}. The fields match again. seq is still ${s.seq}: readers had no way to see the write.`,
      );
    },
  };
  const finish: Instruction = {
    label: o.twoBumps ? 'Make seq even' : 'Add 2 to seq',
    lines: [at('seq.store(s + 2')],
    run(s, t) {
      const v = value(s);
      s.seq = o.twoBumps ? s.seq + 1 : s.seq + 2;
      s.threads[t].completed++;
      return outcome(
        'store',
        0,
        'seq',
        o.twoBumps
          ? `${name(t)} sets seq to ${s.seq}. Even again: the pair (${v}, ${v}) is complete. A reader that started earlier will see a new number and retry.`
          : `${name(t)} sets seq to ${s.seq}. This is its only change to seq, and it comes after both fields were written.`,
      );
    },
  };
  if (!o.twoBumps) return [writeX, writeY, finish];

  const start: Instruction = {
    label: 'Make seq odd',
    lines: [at('unsigned s = '), at('seq.store(s + 1'), at('fence(release)')],
    run(s, t) {
      s.seq++;
      return outcome(
        'store',
        1,
        'seq',
        `${name(t)} sets seq to ${s.seq}. An odd number means a write is in progress, so readers who see it will wait.`,
      );
    },
  };
  return [start, writeX, writeY, finish];
}

function readerProgram(o: Options, code: readonly string[]): Instruction[] {
  const at = (text: string) => lineOf(code, text);

  /** Ends a read: the pair goes out, and a pair that never existed is a bug. */
  const give = (s: SeqState, t: number) => {
    const me = s.threads[t];
    const a = me.a!;
    const b = me.b!;
    s.returned.push({ by: t, a, b });
    me.completed++;
    if (a === b) return;
    const why = !o.secondCheck
      ? `It never looked at seq again, so it couldn't see the write in between.`
      : me.s1! % 2 === 1
        ? `seq was ${me.s1}, odd, both times: the writer was busy all along, and only the odd check would have caught it.`
        : `seq stayed ${me.s1} because the writer changes it only after both writes.`;
    s.violations.push({
      by: t,
      a,
      b,
      text: `${name(t)} returns x = ${a}, y = ${b}. The writer never stored that pair: this is a torn read. ${why}`,
    });
  };

  const loadS1: Instruction = {
    label: 'Read seq',
    lines: o.oddCheck ? [at('s1 = seq'), at('s1 & 1')] : [at('s1 = seq')],
    run(s, t) {
      const me = s.threads[t];
      me.s1 = s.seq;
      me.a = me.b = me.s2 = null;
      const odd = s.seq % 2 === 1;
      if (o.oddCheck && odd) {
        me.retries++;
        return outcome(
          'blocked',
          0,
          'seq',
          `${name(t)} reads seq = ${s.seq}. It is odd, so a write is in progress. ${name(t)} tries again.`,
        );
      }
      return outcome(
        'load',
        1,
        'seq',
        odd
          ? `${name(t)} reads seq = ${s.seq}. It is odd, so the writer is busy, but this reader doesn't check and starts copying.`
          : o.oddCheck
            ? `${name(t)} reads seq = ${s.seq}. It is even, so no write is in progress at this moment.`
            : `${name(t)} reads seq = ${s.seq} and starts copying.`,
      );
    },
  };

  const copyX: Instruction = {
    label: 'Copy x',
    lines: [at('a = x')],
    run(s, t) {
      const me = s.threads[t];
      me.a = s.x;
      return outcome(
        'read',
        2,
        'x',
        writerBusy(s)
          ? `${name(t)} copies x = ${s.x}. The writer is in the middle of a write, so this x may not belong with the y that ${name(t)} reads next.`
          : s.seq !== me.s1
            ? `${name(t)} copies x = ${s.x}. seq has changed since ${name(t)} read it, so a write happened in between.`
            : `${name(t)} copies x = ${s.x}. Nobody is writing, so it matches y right now.`,
      );
    },
  };

  const copyY: Instruction = {
    label: o.secondCheck ? 'Copy y' : 'Copy y and return',
    lines: o.secondCheck ? [at('b = y')] : [at('b = y'), at('not read again')],
    run(s, t) {
      const me = s.threads[t];
      me.b = s.y;
      const a = me.a!;
      const b = me.b;
      if (!o.secondCheck) {
        give(s, t);
        return outcome(
          'read',
          0,
          'y',
          `${name(t)} copies y = ${b} and returns (${a}, ${b}) without looking at seq again. This time the pair is real.`,
        );
      }
      return outcome(
        'read',
        3,
        'y',
        a === b
          ? `${name(t)} copies y = ${b}. The copies match, but ${name(t)} can't know they belong together without looking at seq again.`
          : `${name(t)} copies y = ${b}. Its copies are now x = ${a}, y = ${b}, a pair the writer never stored. Only the second look at seq can catch it.`,
      );
    },
  };

  if (!o.secondCheck) return [loadS1, copyX, copyY];

  const loadS2: Instruction = {
    label: 'Read seq again',
    lines: [at('fence(acquire)'), at('s2 = seq'), at('s1 == s2')],
    run(s, t) {
      const me = s.threads[t];
      me.s2 = s.seq;
      if (me.s2 !== me.s1) {
        me.retries++;
        return outcome(
          'blocked',
          0,
          'seq',
          `${name(t)} reads seq = ${me.s2}, but it was ${me.s1} before. A write got in between, so ${name(t)} throws its copies away and starts over.`,
        );
      }
      give(s, t);
      return outcome(
        'load',
        0,
        'seq',
        `${name(t)} reads seq = ${me.s2} again, the same number as before, so no write got in between. It returns (${me.a}, ${me.b}).`,
      );
    },
  };

  return [loadS1, copyX, copyY, loadS2];
}

const initial = (): SeqState => ({
  seq: 0,
  x: 0,
  y: 0,
  threads: THREADS.map(() => ({
    pc: 0,
    completed: 0,
    s1: null,
    a: null,
    b: null,
    s2: null,
    retries: 0,
  })),
  returned: [],
  violations: [],
});

const clone = (s: SeqState): SeqState => ({
  ...s,
  threads: s.threads.map((t) => ({ ...t })),
  returned: [...s.returned],
  violations: [...s.violations],
});

/** A reader at the top of its loop has no copies that matter, so they are left out. */
function key(s: SeqState): string {
  let k = `${s.seq},${s.x},${s.y}`;
  for (const t of s.threads)
    k += t.pc === 0 ? `/${t.completed}` : `/${t.pc},${t.completed},${t.s1},${t.a},${t.b}`;
  return k;
}

function build(
  o: Options,
): Omit<ConcurrentVariant<SeqState, SeqTouched>, 'id' | 'name' | 'correct' | 'summary' | 'demo'> {
  const code = codeFor(o);
  const writer = { code, instructions: writerProgram(o, code) };
  const reader = { code, instructions: readerProgram(o, code) };
  return {
    threads: THREADS,
    code,
    initial,
    clone,
    key,
    programOf: (t) => (t === 0 ? writer : reader),
    start:
      'seq is 0 and x = y = 0. Choose who goes first, or press Play and let the scheduler choose.',
    // Two writes are enough for a reader to be overtaken twice; more only adds states.
    quota: [3, 2, 2],
  };
}

const variants: ConcurrentVariant<SeqState, SeqTouched>[] = [
  {
    ...build({ twoBumps: true, oddCheck: true, secondCheck: true }),
    id: 'correct',
    name: 'Correct',
    correct: true,
    summary:
      'One writer, many readers, no lock. The writer makes a counter odd while it writes. A reader copies the data and keeps it only if the counter was even and did not change.',
  },
  {
    ...build({ twoBumps: true, oddCheck: true, secondCheck: false }),
    id: 'no-recheck',
    name: 'No recheck',
    correct: false,
    summary:
      'The reader looks at seq only before copying. A write that starts after that look goes unnoticed.',
    demo: [1, 0, 0, 1, 1],
  },
  {
    ...build({ twoBumps: true, oddCheck: false, secondCheck: true }),
    id: 'no-odd-check',
    name: 'No odd check',
    correct: false,
    summary:
      'The reader never asks whether seq is odd. If a write is going on the whole time, seq looks the same before and after.',
    demo: [0, 1, 0, 1, 1, 1],
  },
  {
    ...build({ twoBumps: false, oddCheck: true, secondCheck: true }),
    id: 'one-bump',
    name: 'One bump',
    correct: false,
    summary:
      'The writer changes seq once, after writing. While it writes, seq looks the same as before, so readers can copy half a write.',
    demo: [1, 0, 1, 1, 1],
  },
];

export const SEQLOCK: ConcurrentAlgorithm<SeqState, SeqTouched> = {
  id: 'seqlock',
  name: 'Seqlock',
  variants,
  opNames: {
    load: 'reads seq',
    store: 'changes seq',
    write: 'writes a field',
    read: 'copies a field',
    blocked: 'sees a write, retries',
    bug: 'returns a pair that never existed',
  },
  promise: 'No reader returned a pair the writer never stored.',
};
