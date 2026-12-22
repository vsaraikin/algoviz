import type { SimState } from '@/engine/concurrency/sim';
import {
  firstStepOf,
  replayVariant,
  stepVariant,
  type ConcurrentStep,
  type ConcurrentVariant,
} from '@/engine/concurrency/variant';

export const MAX_STEPS = 400;

/** A run: the steps so far and the one on screen. The same idea as the queue pages' run. */
export interface Run<S extends SimState, T> {
  variant: ConcurrentVariant<S, T>;
  steps: ConcurrentStep<S, T>[];
  index: number;
}

export type RunAction<S extends SimState, T> =
  | { type: 'thread'; thread: number }
  | { type: 'seek'; index: number }
  | {
      type: 'load';
      variant: ConcurrentVariant<S, T>;
      schedule?: readonly number[];
      at?: 'start' | 'end';
    };

export function newRun<S extends SimState, T>(
  variant: ConcurrentVariant<S, T>,
  schedule: readonly number[] = [],
  at: 'start' | 'end' = 'start',
): Run<S, T> {
  const steps = schedule.length
    ? replayVariant(variant, schedule.slice(0, MAX_STEPS))
    : [firstStepOf(variant)];
  return { variant, steps, index: at === 'end' ? steps.length - 1 : 0 };
}

export function runReducer<S extends SimState, T>(
  run: Run<S, T>,
  action: RunAction<S, T>,
): Run<S, T> {
  switch (action.type) {
    case 'seek':
      return { ...run, index: Math.min(run.steps.length - 1, Math.max(0, action.index)) };
    case 'load':
      return newRun(action.variant, action.schedule, action.at);
    case 'thread': {
      // Choosing a thread in the past starts a new future from that point.
      const past = run.steps.slice(0, run.index + 1);
      if (past.length > MAX_STEPS) return run;
      const step = stepVariant(run.variant, past[run.index].state, action.thread);
      return { ...run, steps: [...past, step], index: past.length };
    }
  }
}

export const scheduleOf = <S extends SimState, T>(
  run: Run<S, T>,
  upTo = run.steps.length - 1,
): string =>
  run.steps
    .slice(1, upTo + 1)
    .map((s) => s.thread)
    .join('');

/** Schedules come from links, so anything but valid thread numbers is dropped. */
export function parseSchedule(text: string | null, threads: number): number[] {
  if (!text || !/^[0-9]+$/.test(text)) return [];
  const list = [...text].map(Number);
  return list.every((t) => t < threads) ? list.slice(0, MAX_STEPS) : [];
}
