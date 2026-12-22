import { replayWith, stepWith, type Machine } from '@/engine/concurrency/sim';
import { cloneCache, newCache } from './cache';
import type { OpKind, Outcome, Program, QueueState, QueueStep, QueueVariant } from './types';

export function initialState(v: QueueVariant): QueueState {
  const n = v.threads.length;
  return {
    cells: Array.from({ length: v.capacity }, (_, i) => ({
      value: null,
      mark: 'empty',
      seq: i,
      full: false,
    })),
    head: 0,
    tail: 0,
    headVersion: 0,
    tailVersion: 0,
    threads: v.threads.map(() => ({ pc: 0, pos: null, posVersion: 0, held: null, completed: 0 })),
    delivered: [],
    packed: newCache(1, n),
    padded: newCache(2, n),
    violations: [],
  };
}

const cloneState = (s: QueueState): QueueState => ({
  ...s,
  cells: s.cells.map((c) => ({ ...c })),
  threads: s.threads.map((t) => ({ ...t })),
  delivered: [...s.delivered],
  packed: cloneCache(s.packed),
  padded: cloneCache(s.padded),
  violations: [...s.violations],
});

export const programOf = (v: QueueVariant, thread: number): Program =>
  v.threads[thread].role === 'producer' ? v.producer : v.consumer;

export const nextInstruction = (v: QueueVariant, s: QueueState, thread: number) =>
  programOf(v, thread).instructions[s.threads[thread].pc];

/** The queue as a generic machine, so it shares the stepping and checking code. */
export const machineOf = (v: QueueVariant): Machine<QueueState, OpKind, Outcome['touched']> => ({
  programOf: (thread) => programOf(v, thread),
  clone: cloneState,
});

/** Lets one thread do exactly one operation on shared memory. Never mutates its input. */
export const stepThread = (v: QueueVariant, s: QueueState, thread: number): QueueStep =>
  stepWith(machineOf(v), s, thread);

export const firstStep = (v: QueueVariant): QueueStep => ({
  thread: null,
  kind: 'init',
  note: 'The queue is empty. Choose which thread goes first, or press Play and let the scheduler choose.',
  lines: [],
  touched: null,
  violation: null,
  state: initialState(v),
});

/** Replays a schedule: a list of thread numbers, one per operation. */
export const replay = (v: QueueVariant, schedule: readonly number[]): QueueStep[] =>
  replayWith(machineOf(v), firstStep(v), schedule);
