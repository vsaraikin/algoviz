import {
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
} from './ops';
import type { Instruction, Program, QueueAlgorithm, QueueVariant, ThreadDef } from './types';

const N = 4;
const slot = (pos: number) => pos % N;

const PUSH_CODE = [
  'bool push(T v) {',
  '  auto t = tail.load(relaxed);',
  '  auto h = head.load(acquire);',
  '  if (t - h == N) return false;',
  '  buf[t % N] = v;',
  '  tail.store(t + 1, release);',
  '  return true;',
  '}',
] as const;

const PUSH_CODE_EARLY = [
  'bool push(T v) {',
  '  auto t = tail.load(relaxed);',
  '  auto h = head.load(acquire);',
  '  if (t - h == N) return false;',
  '  tail.store(t + 1, release);  // too early',
  '  buf[t % N] = v;',
  '  return true;',
  '}',
] as const;

const POP_CODE = [
  'bool pop(T& out) {',
  '  auto h = head.load(relaxed);',
  '  auto t = tail.load(acquire);',
  '  if (h == t) return false;',
  '  out = buf[h % N];',
  '  head.store(h + 1, release);',
  '  return true;',
  '}',
] as const;

function pushProgram(threads: ThreadDef[], early: boolean): Program {
  const name = (t: number) => threads[t].name;
  const shared = threads.filter((t) => t.role === 'producer').length > 1;

  const load: Instruction = {
    label: 'Read tail',
    lines: [1],
    run(s, t) {
      const pos = loadPos(s, t, 'tail');
      return outcome(
        'load',
        1,
        'tail',
        shared
          ? `${name(t)} reads tail = ${pos} and plans to use cell ${slot(pos)}. Nothing stops another producer from reading the same number.`
          : `${name(t)} reads tail = ${pos}. Nobody else ever writes tail, so this number can't go out of date.`,
      );
    },
  };
  const check: Instruction = {
    label: 'Read head, is it full?',
    lines: [2, 3],
    run(s, t) {
      const pos = posOf(s, t);
      const head = loadIndex(s, t, 'head');
      if (pos - head === N) {
        giveUp(s, t);
        return outcome(
          'blocked',
          0,
          'head',
          `${name(t)} reads head = ${head}. All ${N} cells are in use, so push returns false and has to be tried again.`,
        );
      }
      return outcome(
        'load',
        2,
        'head',
        `${name(t)} reads head = ${head}. ${Math.max(0, pos - head)} of ${N} cells are in use, so there is room. Head may have moved on since, but that only frees more cells.`,
      );
    },
  };
  const write = (goto: number): Instruction => ({
    label: 'Write the cell',
    lines: [early ? 5 : 4],
    run(s, t) {
      const cell = slot(posOf(s, t));
      const pos = posOf(s, t);
      const item = nextItem(s, t);
      writeCell(s, t, cell, name(t));
      if (early) complete(s, t);
      return outcome(
        'write',
        goto,
        cell,
        early
          ? `${name(t)} finally writes ${itemName(item)} into cell ${cell}. The consumer was told it was ready before this write.`
          : s.tail > pos
            ? `${name(t)} writes ${itemName(item)} into cell ${cell}. Tail is already past it, so the consumer may be reading this cell right now.`
            : `${name(t)} writes ${itemName(item)} into cell ${cell}. The consumer can't see it yet, because tail hasn't moved.`,
      );
    },
  });
  const publish = (goto: number): Instruction => ({
    label: 'Move tail',
    lines: [early ? 4 : 5],
    run(s, t) {
      const pos = posOf(s, t);
      const was = s.tail;
      const { value } = s.cells[slot(pos)];
      storeIndex(s, t, 'tail', pos + 1);
      if (!early) complete(s, t);
      return outcome(
        'store',
        goto,
        'tail',
        early
          ? `${name(t)} moves tail to ${pos + 1} before writing the cell. The consumer now thinks cell ${slot(pos)} is ready.`
          : was > pos + 1
            ? `${name(t)} sets tail to ${pos + 1}, but it was already ${was}. That moves tail back, to cells that were already used.`
            : was === pos + 1
              ? `${name(t)} sets tail to ${pos + 1}, and it was ${was} already. Two pushes moved tail by one, so one item has no place in the queue.`
              : value && value.by !== t
                ? `${name(t)} moves tail to ${pos + 1}. It thinks it hands over its own item, but ${name(value.by)} has written over it.`
                : `${name(t)} moves tail to ${pos + 1}. This one store hands the item over: release makes the write to the cell visible first.`,
      );
    },
  });

  return early
    ? { code: PUSH_CODE_EARLY, instructions: [load, check, publish(3), write(0)] }
    : { code: PUSH_CODE, instructions: [load, check, write(3), publish(0)] };
}

function popProgram(threads: ThreadDef[]): Program {
  const name = (t: number) => threads[t].name;
  return {
    code: POP_CODE,
    instructions: [
      {
        label: 'Read head',
        lines: [1],
        run(s, t) {
          const pos = loadPos(s, t, 'head');
          return outcome(
            'load',
            1,
            'head',
            `${name(t)} reads head = ${pos}. Only the consumer writes head, so this number can't go out of date.`,
          );
        },
      },
      {
        label: 'Read tail, is it empty?',
        lines: [2, 3],
        run(s, t) {
          const pos = posOf(s, t);
          const tail = loadIndex(s, t, 'tail');
          if (pos === tail) {
            giveUp(s, t);
            return outcome(
              'blocked',
              0,
              'tail',
              `${name(t)} reads tail = ${tail}, the same as head. The queue is empty, so pop returns false.`,
            );
          }
          return outcome(
            'load',
            2,
            'tail',
            s.cells[slot(pos)].mark === 'fresh'
              ? `${name(t)} reads tail = ${tail}. Head is ${pos}, so cell ${slot(pos)} is ready to read.`
              : `${name(t)} reads tail = ${tail}. Head is ${pos}, so it believes cell ${slot(pos)} is ready. Nothing new has been written there.`,
          );
        },
      },
      {
        label: 'Read the cell',
        lines: [4],
        run(s, t) {
          const cell = slot(posOf(s, t));
          readCell(s, t, cell, name(t));
          const { held } = s.threads[t];
          return outcome(
            'read',
            3,
            cell,
            `${name(t)} copies ${held ? itemName(held) : 'nothing'} out of cell ${cell}. The producer can't reuse the cell until head moves.`,
          );
        },
      },
      {
        label: 'Move head',
        lines: [5],
        run(s, t) {
          const pos = posOf(s, t);
          storeIndex(s, t, 'head', pos + 1);
          complete(s, t);
          return outcome(
            'store',
            0,
            'head',
            `${name(t)} moves head to ${pos + 1}. Cell ${slot(pos)} is free for the producer again.`,
          );
        },
      },
    ],
  };
}

const ONE_EACH: ThreadDef[] = [
  { name: 'P1', role: 'producer' },
  { name: 'C1', role: 'consumer' },
];
const TWO_PRODUCERS: ThreadDef[] = [
  { name: 'P1', role: 'producer' },
  { name: 'P2', role: 'producer' },
  { name: 'C1', role: 'consumer' },
];

const base = { capacity: N, cellGuard: 'none', wrapped: false } as const;

const variants: QueueVariant[] = [
  {
    ...base,
    id: 'correct',
    name: 'Correct',
    correct: true,
    summary:
      'One producer owns tail, one consumer owns head. Each only reads the other index, so nobody ever has to compete.',
    threads: ONE_EACH,
    producer: pushProgram(ONE_EACH, false),
    consumer: popProgram(ONE_EACH),
  },
  {
    ...base,
    id: 'early-publish',
    name: 'Tail moves too early',
    correct: false,
    summary:
      'The producer moves tail first and writes the cell second. A missing release can give the same result on real hardware.',
    threads: ONE_EACH,
    producer: pushProgram(ONE_EACH, true),
    consumer: popProgram(ONE_EACH),
    demo: [0, 0, 0, 1, 1, 1, 0],
  },
  {
    ...base,
    id: 'two-producers',
    name: 'Two producers',
    correct: false,
    summary:
      'The same code with a second producer. Tail now has two writers, and they can pick the same cell.',
    threads: TWO_PRODUCERS,
    producer: pushProgram(TWO_PRODUCERS, false),
    consumer: popProgram(TWO_PRODUCERS),
    demo: [0, 1, 0, 1, 0, 1, 0, 1],
  },
];

export const SPSC: QueueAlgorithm = { id: 'spsc', name: 'SPSC queue', variants };
