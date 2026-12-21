import { initialState, stepThread } from './machine';
import type { QueueState, QueueVariant } from './types';

export interface CheckLimits {
  pushes: number;
  pops: number;
  maxStates: number;
}

export type CheckResult =
  | { kind: 'ok'; states: number }
  | { kind: 'bug'; states: number; schedule: number[] }
  | { kind: 'gave-up'; states: number };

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
  interface Visit {
    state: QueueState;
    parent: number;
    thread: number;
  }
  const visits: Visit[] = [{ state: initialState(v), parent: -1, thread: -1 }];
  const seen = new Set([keyOf(visits[0].state)]);
  const quota = v.threads.map((t) => (t.role === 'producer' ? limits.pushes : limits.pops));

  for (let i = 0; i < visits.length; i++) {
    const { state } = visits[i];
    for (let t = 0; t < v.threads.length; t++) {
      if (state.threads[t].completed >= quota[t]) continue;
      const step = stepThread(v, state, t);
      if (step.violation) {
        const schedule = [t];
        for (let j = i; visits[j].parent !== -1; j = visits[j].parent)
          schedule.unshift(visits[j].thread);
        return { kind: 'bug', states: seen.size, schedule };
      }
      const key = keyOf(step.state);
      if (seen.has(key)) continue;
      if (seen.size >= limits.maxStates) return { kind: 'gave-up', states: seen.size };
      seen.add(key);
      visits.push({ state: step.state, parent: i, thread: t });
    }
    // The state itself is no longer needed, only the way back to it.
    visits[i].state = undefined as unknown as QueueState;
  }
  return { kind: 'ok', states: seen.size };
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
