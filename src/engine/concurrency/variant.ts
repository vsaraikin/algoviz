import type { OpKind } from '@/engine/queue/types';
import {
  replayWith,
  searchSchedules,
  stepWith,
  type CheckResult,
  type Machine,
  type SimState,
  type SimStep,
} from './sim';

export interface ConcurrentThread {
  name: string;
  /** What the thread does, in a word: writer, reader, thread. */
  role: string;
  /** Which side of the picture its card goes on. */
  side: 'left' | 'right';
}

/**
 * One version of an algorithm: its threads, its code and its shared memory.
 * Every thread's program uses the same listing, so one code panel shows them all.
 */
export interface ConcurrentVariant<S extends SimState, T> extends Machine<S, OpKind, T> {
  id: string;
  name: string;
  correct: boolean;
  summary: string;
  threads: readonly ConcurrentThread[];
  code: readonly string[];
  initial(): S;
  /** The note before anything has run. */
  start: string;
  key(s: S): string;
  /** How many operations each thread may finish when every schedule is tried. */
  quota: readonly number[];
  /** A schedule that shows the bug, for broken versions. */
  demo?: number[];
}

export interface ConcurrentAlgorithm<S extends SimState, T> {
  id: string;
  name: string;
  variants: ConcurrentVariant<S, T>[];
  /** What each mark on the timeline means here. Only the kinds the algorithm uses. */
  opNames: Partial<Record<OpKind, string>>;
  /** What "no bug" means, for the result of trying every schedule. */
  promise: string;
}

export type ConcurrentStep<S extends SimState, T> = SimStep<S, OpKind, T>;

export const MAX_STATES = 400_000;

export const firstStepOf = <S extends SimState, T>(
  v: ConcurrentVariant<S, T>,
): ConcurrentStep<S, T> => ({
  thread: null,
  kind: 'init',
  note: v.start,
  lines: [],
  touched: null,
  violation: null,
  state: v.initial(),
});

export const stepVariant = <S extends SimState, T>(
  v: ConcurrentVariant<S, T>,
  s: S,
  thread: number,
): ConcurrentStep<S, T> => stepWith(v, s, thread);

export const replayVariant = <S extends SimState, T>(
  v: ConcurrentVariant<S, T>,
  schedule: readonly number[],
): ConcurrentStep<S, T>[] => replayWith(v, firstStepOf(v), schedule);

export const checkVariant = <S extends SimState, T>(v: ConcurrentVariant<S, T>): CheckResult =>
  searchSchedules(v, {
    initial: v.initial(),
    threads: v.threads.length,
    key: (s) => v.key(s),
    canRun: (s, t) => s.threads[t].completed < v.quota[t],
    maxStates: MAX_STATES,
  });

/** The index of the one line that contains a piece of text, so line numbers follow the listing. */
export function lineOf(code: readonly string[], text: string): number {
  const found = code.flatMap((line, i) => (line.includes(text) ? [i] : []));
  if (found.length !== 1) throw new Error(`"${text}" is on ${found.length} lines`);
  return found[0];
}
