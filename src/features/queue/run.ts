import { firstStep, replay, stepThread, type QueueStep, type QueueVariant } from '@/engine/queue';

export const MAX_STEPS = 400;

export interface Run {
  variant: QueueVariant;
  steps: QueueStep[];
  index: number;
}

export type RunAction =
  | { type: 'thread'; thread: number }
  | { type: 'seek'; index: number }
  | { type: 'load'; variant: QueueVariant; schedule?: readonly number[]; at?: 'start' | 'end' };

export function newRun(
  variant: QueueVariant,
  schedule: readonly number[] = [],
  at: 'start' | 'end' = 'start',
): Run {
  const steps = schedule.length
    ? replay(variant, schedule.slice(0, MAX_STEPS))
    : [firstStep(variant)];
  return { variant, steps, index: at === 'end' ? steps.length - 1 : 0 };
}

export function runReducer(run: Run, action: RunAction): Run {
  switch (action.type) {
    case 'seek':
      return { ...run, index: Math.min(run.steps.length - 1, Math.max(0, action.index)) };
    case 'load':
      return newRun(action.variant, action.schedule, action.at);
    case 'thread': {
      // Choosing a thread in the past starts a new future from that point.
      const past = run.steps.slice(0, run.index + 1);
      if (past.length > MAX_STEPS) return run;
      const step = stepThread(run.variant, past[run.index].state, action.thread);
      return { ...run, steps: [...past, step], index: past.length };
    }
  }
}

export const scheduleOf = (run: Run, upTo = run.steps.length - 1): string =>
  run.steps
    .slice(1, upTo + 1)
    .map((s) => s.thread)
    .join('');

/** Schedules come from links, so anything but valid thread numbers is dropped. */
export function parseSchedule(text: string | null, variant: QueueVariant): number[] {
  if (!text || !/^[0-9]+$/.test(text)) return [];
  const threads = [...text].map(Number);
  return threads.every((t) => t < variant.threads.length) ? threads.slice(0, MAX_STEPS) : [];
}
