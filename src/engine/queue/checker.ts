import { searchSchedules, type CheckResult } from '@/engine/concurrency/sim';
import { initialState, machineOf } from './machine';
import type { QueueState, QueueVariant } from './types';

export type { CheckResult };

export interface CheckLimits {
  pushes: number;
  pops: number;
  maxStates: number;
}

/** Everything that decides what can happen next. Notes and cache counters are left out. */
function keyOf(s: QueueState): string {
  let k = `${s.head},${s.tail}`;
  for (const c of s.cells)
    k += `|${c.value ? `${c.value.by}.${c.value.n}` : ''}${c.mark[0]}${c.seq}${c.full ? 1 : 0}`;
  for (const t of s.threads) k += `/${t.pc},${t.pos ?? ''},${t.completed}`;
  return k;
}

/**
 * Tries every order in which the threads can run, breadth first, so the
 * schedule it returns is one of the shortest that breaks the queue. The number
 * of pushes and pops per thread is limited, otherwise it would never end.
 */
export function checkAllSchedules(v: QueueVariant, limits: CheckLimits): CheckResult {
  const quota = v.threads.map((t) => (t.role === 'producer' ? limits.pushes : limits.pops));
  return searchSchedules(machineOf(v), {
    initial: initialState(v),
    threads: v.threads.length,
    key: keyOf,
    canRun: (s, t) => s.threads[t].completed < quota[t],
    maxStates: limits.maxStates,
  });
}

/**
 * Enough operations to go around the ring and reach every bug here, few enough
 * to finish at once. Four threads get fewer each, so variants meant to pass are
 * checked with a smaller ring (see checkWith).
 */
export const limitsFor = (v: QueueVariant): CheckLimits =>
  v.threads.length <= 2
    ? { pushes: 6, pops: 6, maxStates: 400_000 }
    : v.threads.length === 3
      ? { pushes: 3, pops: 6, maxStates: 400_000 }
      : { pushes: 2, pops: 2, maxStates: 400_000 };
