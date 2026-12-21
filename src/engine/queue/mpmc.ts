import {
  casIndex,
  complete,
  giveUp,
  itemName,
  loadIndex,
  loadPos,
  nextItem,
  outcome,
  posOf,
  readCell,
  storeIndex,
  writeCell,
  type Index,
} from './ops';
import type {
  Instruction,
  Program,
  QueueAlgorithm,
  QueueState,
  QueueVariant,
  ThreadDef,
} from './types';

const THREADS: ThreadDef[] = [
  { name: 'P1', role: 'producer' },
  { name: 'P2', role: 'producer' },
  { name: 'C1', role: 'consumer' },
  { name: 'C2', role: 'consumer' },
];
const name = (t: number) => THREADS[t].name;

type Guard = 'seq' | 'flag' | 'none';

interface Options {
  capacity: number;
  guard: Guard;
  /** Claim the index with compare-and-swap, or with a plain store (broken). */
  cas: boolean;
  /** The index counts 0..N-1 and wraps, instead of growing forever. */
  wrapped: boolean;
}

/* The code shown next to the ring. Line numbers in LINES below point into it. */

const seqClaim = (cas: boolean, index: Index) =>
  cas
    ? [
        `    else if (${index}.compare_exchange_weak(`,
        '                 pos, pos + 1, relaxed))',
        '      break;',
      ]
    : ['    else {', `      ${index}.store(pos + 1, relaxed);  // no CAS`, '      break; }'];

const seqPush = (cas: boolean) => [
  'bool push(T v) {',
  '  Cell* c;',
  '  size_t pos = tail.load(relaxed);',
  '  for (;;) {',
  '    c = &cells[pos % N];',
  '    size_t seq = c->seq.load(acquire);',
  '    auto dif = ptrdiff_t(seq - pos);',
  '    if (dif < 0) return false;  // full',
  '    if (dif > 0)',
  '      pos = tail.load(relaxed);',
  ...seqClaim(cas, 'tail'),
  '  }',
  '  c->data = v;',
  '  c->seq.store(pos + 1, release);',
  '  return true;',
  '}',
];
const seqPop = (cas: boolean) => [
  'bool pop(T& out) {',
  '  Cell* c;',
  '  size_t pos = head.load(relaxed);',
  '  for (;;) {',
  '    c = &cells[pos % N];',
  '    size_t seq = c->seq.load(acquire);',
  '    auto dif = ptrdiff_t(seq - (pos + 1));',
  '    if (dif < 0) return false;  // empty',
  '    if (dif > 0)',
  '      pos = head.load(relaxed);',
  ...seqClaim(cas, 'head'),
  '  }',
  '  out = c->data;',
  '  c->seq.store(pos + N, release);',
  '  return true;',
  '}',
];
const SEQ_LINES = {
  load: [2],
  check: [4, 5, 6, 7, 8],
  reload: [9],
  claim: [10, 11, 12],
  data: [14],
  publish: [15],
};

const FLAG_PUSH = [
  'bool push(T v) {',
  '  size_t pos = tail.load();  // 0 .. N-1',
  '  for (;;) {',
  '    if (cells[pos].full.load())',
  '      return false;',
  '    if (tail.compare_exchange_weak(',
  '            pos, (pos + 1) % N))',
  '      break;',
  '  }',
  '  cells[pos].data = v;',
  '  cells[pos].full.store(true);',
  '  return true;',
  '}',
];
const FLAG_POP = [
  'bool pop(T& out) {',
  '  size_t pos = head.load();  // 0 .. N-1',
  '  for (;;) {',
  '    if (!cells[pos].full.load())',
  '      return false;',
  '    if (head.compare_exchange_weak(',
  '            pos, (pos + 1) % N))',
  '      break;',
  '  }',
  '  out = cells[pos].data;',
  '  cells[pos].full.store(false);',
  '  return true;',
  '}',
];
const BARE_PUSH = [
  'bool push(T v) {',
  '  size_t pos = tail.load();',
  '  for (;;) {',
  '    if (pos - head.load() == N)',
  '      return false;',
  '    if (tail.compare_exchange_weak(',
  '            pos, pos + 1))',
  '      break;',
  '  }',
  '  cells[pos % N] = v;',
  '  return true;',
  '}',
];
const BARE_POP = [
  'bool pop(T& out) {',
  '  size_t pos = head.load();',
  '  for (;;) {',
  '    if (pos == tail.load())',
  '      return false;',
  '    if (head.compare_exchange_weak(',
  '            pos, pos + 1))',
  '      break;',
  '  }',
  '  out = cells[pos % N];',
  '  return true;',
  '}',
];
/** The flag and the bare version have the same shape. The bare one never publishes. */
const PLAIN_LINES = {
  load: [1],
  check: [3, 4],
  reload: [],
  claim: [5, 6, 7],
  data: [9],
  publish: [10],
};

const LINES = { seq: SEQ_LINES, flag: PLAIN_LINES, none: PLAIN_LINES };

const codeFor = (push: boolean, o: Options) =>
  o.guard === 'seq'
    ? push
      ? seqPush(o.cas)
      : seqPop(o.cas)
    : o.guard === 'flag'
      ? push
        ? FLAG_PUSH
        : FLAG_POP
      : push
        ? BARE_PUSH
        : BARE_POP;

function buildProgram(role: 'producer' | 'consumer', o: Options): Program {
  const push = role === 'producer';
  const mine: Index = push ? 'tail' : 'head';
  const other: Index = push ? 'head' : 'tail';
  const N = o.capacity;
  const at = LINES[o.guard];
  const slot = (pos: number) => pos % N;

  const load: Instruction = {
    label: `Read ${mine}`,
    lines: at.load,
    run(s, t) {
      const pos = loadPos(s, t, mine);
      return outcome(
        'load',
        1,
        mine,
        `${name(t)} reads ${mine} = ${pos}, so it will try cell ${slot(pos)}. This is only a guess: another ${role} may get there first.`,
      );
    },
  };

  /** The same load, but from inside the loop. Only the sequence version needs it. */
  const reload: Instruction = { ...load, label: `Read ${mine} again`, lines: at.reload };

  /** Another thread that has already claimed this cell and is not done with it. */
  const alsoIn = (s: QueueState, t: number, cell: number) =>
    THREADS.findIndex((_, i) => {
      const other = s.threads[i];
      return (
        i !== t && other.pc >= 3 && other.pc <= 4 && other.pos !== null && slot(other.pos) === cell
      );
    });
  const whyNotReady = (s: QueueState, pos: number) => {
    const c = s.cells[slot(pos)];
    if (push)
      return c.mark === 'taken'
        ? 'A consumer has copied the item out but has not released the cell yet, so push reports full'
        : 'Its old item is still there, so the queue is full';
    return s.tail > pos
      ? 'A producer has claimed this cell and is not done yet. Even if later cells are ready, they wait behind this one'
      : 'Nothing has been published there yet, so there is nothing to take';
  };

  const checkSeq: Instruction = {
    label: 'Check the cell number',
    lines: at.check,
    run(s, t) {
      const pos = posOf(s, t);
      const cell = slot(pos);
      const { seq } = s.cells[cell];
      const want = push ? pos : pos + 1;
      if (seq < want) {
        giveUp(s, t);
        return outcome(
          'blocked',
          0,
          cell,
          `Cell ${cell} has number ${seq}, and ${name(t)} needs ${want}. ${whyNotReady(s, pos)}. Return false.`,
          [4, 5, 6, 7],
        );
      }
      if (seq > want) {
        return outcome(
          'blocked',
          5,
          cell,
          `Cell ${cell} has number ${seq}, already past ${want}. Another ${role} used this turn, so ${name(t)} reads ${mine} again.`,
        );
      }
      return outcome(
        'load',
        2,
        cell,
        `Cell ${cell} has number ${seq}, exactly what ${name(t)} needs. The cell is ${push ? 'free' : 'ready to read'} on this lap.`,
      );
    },
  };
  const checkFlag: Instruction = {
    label: 'Check the full flag',
    lines: at.check,
    run(s, t) {
      const cell = slot(posOf(s, t));
      const { full } = s.cells[cell];
      if (full === push) {
        giveUp(s, t);
        return outcome(
          'blocked',
          0,
          cell,
          `Cell ${cell} is ${full ? 'full' : 'empty'}, so ${push ? 'push' : 'pop'} returns false.`,
        );
      }
      return outcome(
        'load',
        2,
        cell,
        `Cell ${cell} is ${full ? 'full' : 'empty'}, so ${name(t)} may ${push ? 'write' : 'read'} it. The flag doesn't say which lap this is.`,
        [3],
      );
    },
  };
  const checkBare: Instruction = {
    label: push ? 'Read head, is it full?' : 'Read tail, is it empty?',
    lines: at.check,
    run(s, t) {
      const pos = posOf(s, t);
      const value = loadIndex(s, t, other);
      if (push ? pos - value === N : pos === value) {
        giveUp(s, t);
        return outcome(
          'blocked',
          0,
          other,
          `${name(t)} reads ${other} = ${value}. The queue is ${push ? 'full' : 'empty'}, so ${push ? 'push' : 'pop'} returns false.`,
        );
      }
      return outcome(
        'load',
        2,
        other,
        push
          ? `${name(t)} reads head = ${value}. By the counters there is room.`
          : `${name(t)} reads tail = ${value}. That only says a producer has claimed cell ${slot(pos)}, not that it has written it.`,
        [3],
      );
    },
  };

  const claim: Instruction = {
    label: o.cas ? `CAS ${mine}` : `Store ${mine}`,
    lines: at.claim,
    run(s, t) {
      const pos = posOf(s, t);
      const cell = slot(pos);
      const next = o.wrapped ? (pos + 1) % N : pos + 1;
      const rival = alsoIn(s, t, cell);
      const both =
        rival === -1
          ? ''
          : `${name(rival)} is still working in cell ${cell}, and now ${name(t)} thinks the cell is its own too.`;
      if (!o.cas) {
        const now = s[mine];
        storeIndex(s, t, mine, next);
        return outcome(
          'store',
          3,
          mine,
          now === pos
            ? `${name(t)} sets ${mine} to ${next} with a plain store. It never checks that ${mine} is still ${pos}.`
            : `${name(t)} sets ${mine} to ${next}, but it was already ${now}. ${both || (next < now ? `That moves ${mine} back, to turns that were already used.` : `Two ${role}s have used one turn.`)}`,
        );
      }
      const r = casIndex(s, t, mine, next);
      if (!r.ok) {
        return outcome(
          'cas-fail',
          1,
          mine,
          `CAS fails: ${name(t)} expected ${mine} = ${pos}, but it is ${r.actual} now. Someone else moved it first. Try again with ${r.actual}.`,
          at.claim.slice(0, 2),
        );
      }
      // The earlier check is out of date if the cell has changed since.
      const stale = o.guard === 'flag' && s.cells[cell].full === push;
      const moved = `CAS succeeds: ${mine} goes from ${pos} to ${next} in one step.`;
      const note =
        r.aba && stale
          ? `CAS succeeds, and it shouldn't. ${mine} is ${pos} again only because the queue went all the way around while ${name(t)} was asleep. This is the ABA problem.`
          : both
            ? `${moved} But ${both}`
            : r.aba
              ? `${moved} The queue went all the way around since ${name(t)} read ${mine}, and CAS can't tell. This time cell ${cell} happens to be usable, so no harm is done.`
              : o.guard === 'none'
                ? `${moved} That gives ${name(t)} the turn. It doesn't say whether the last ${push ? 'consumer' : 'producer'} is done with cell ${cell}.`
                : `${moved} Cell ${cell} now belongs to ${name(t)} and nobody else.`;
      return outcome('cas', 3, mine, note);
    },
  };

  const last = o.guard === 'none';
  const data: Instruction = {
    label: push ? 'Write the cell' : 'Read the cell',
    lines: at.data,
    run(s, t) {
      const cell = slot(posOf(s, t));
      const goto = last ? 0 : 4;
      if (push) {
        const item = nextItem(s, t);
        const c = s.cells[cell];
        const open = o.guard === 'seq' ? c.seq === posOf(s, t) + 1 : c.full;
        writeCell(s, t, cell, name(t));
        if (last) complete(s, t);
        return outcome(
          'write',
          goto,
          cell,
          last
            ? `${name(t)} writes ${itemName(item)} into cell ${cell}. Consumers could already reach this cell before the write.`
            : open
              ? `${name(t)} writes ${itemName(item)} into cell ${cell}, but the cell is already marked as ready. A consumer may read it at any moment.`
              : `${name(t)} writes ${itemName(item)} into cell ${cell}. No rush: consumers wait until the cell ${o.guard === 'seq' ? 'number' : 'flag'} changes.`,
        );
      }
      readCell(s, t, cell, name(t));
      const { held } = s.threads[t];
      if (last) complete(s, t);
      return outcome(
        'read',
        goto,
        cell,
        `${name(t)} copies ${held ? itemName(held) : 'nothing'} out of cell ${cell}.`,
      );
    },
  };

  const publish: Instruction = {
    label:
      o.guard === 'seq' ? 'Update the cell number' : `Mark the cell ${push ? 'full' : 'empty'}`,
    lines: at.publish,
    run(s, t) {
      const pos = posOf(s, t);
      const cell = slot(pos);
      const c = s.cells[cell];
      complete(s, t);
      if (o.guard === 'flag') {
        c.full = push;
        return outcome(
          'store',
          0,
          cell,
          `${name(t)} marks cell ${cell} as ${push ? 'full' : 'empty'}.`,
        );
      }
      c.seq = push ? pos + 1 : pos + N;
      return outcome(
        'store',
        0,
        cell,
        push
          ? `${name(t)} sets the number of cell ${cell} to ${c.seq}. A consumer with index ${pos} is waiting for exactly that number.`
          : `${name(t)} sets the number of cell ${cell} to ${c.seq}. That opens it for the producer on the next lap.`,
      );
    },
  };

  const check = { seq: checkSeq, flag: checkFlag, none: checkBare }[o.guard];
  return {
    code: codeFor(push, o),
    instructions: [
      load,
      check,
      claim,
      data,
      ...(last ? [] : [publish]),
      ...(o.guard === 'seq' ? [reload] : []),
    ],
  };
}

const build = (o: Options) => ({
  capacity: o.capacity,
  cellGuard: o.guard,
  wrapped: o.wrapped,
  threads: THREADS,
  producer: buildProgram('producer', o),
  consumer: buildProgram('consumer', o),
});

const times = (thread: number, count: number) => Array<number>(count).fill(thread);

const SMALL: QueueVariant = {
  ...build({ capacity: 2, guard: 'seq', cas: true, wrapped: false }),
  id: 'small',
  name: 'Correct, two cells',
  correct: true,
  summary: '',
};

const variants: QueueVariant[] = [
  {
    ...build({ capacity: 4, guard: 'seq', cas: true, wrapped: false }),
    id: 'correct',
    name: 'Correct',
    correct: true,
    checkWith: SMALL,
    summary:
      "Dmitry Vyukov's bounded queue. Threads race for an index with CAS, and a number in every cell says whose turn it is.",
  },
  {
    ...build({ capacity: 4, guard: 'seq', cas: false, wrapped: false }),
    id: 'no-cas',
    name: 'No CAS',
    correct: false,
    summary:
      'The index is moved with a plain store. Two threads can check the same cell and both think they won it.',
    demo: [0, 1, 0, 1, 0, 1, 0, 1],
  },
  {
    ...build({ capacity: 4, guard: 'none', cas: true, wrapped: false }),
    id: 'no-seq',
    name: 'No cell numbers',
    correct: false,
    summary:
      'CAS is still there, but cells have no numbers. A consumer can get to a cell that is claimed and not yet written.',
    demo: [0, 0, 0, 2, 2, 2, 2, 0],
  },
  {
    ...build({ capacity: 2, guard: 'flag', cas: true, wrapped: true }),
    id: 'aba',
    name: 'ABA',
    correct: false,
    summary:
      'Indices wrap around, and cells only say full or empty. An old index can look current again, and CAS believes it.',
    demo: [...times(0, 2), ...times(1, 10), ...times(0, 2)],
  },
];

export const MPMC: QueueAlgorithm = { id: 'mpmc', name: 'MPMC queue', variants };
