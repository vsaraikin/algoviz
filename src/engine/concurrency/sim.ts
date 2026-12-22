/**
 * The machinery every concurrency page shares, whatever its shared memory looks
 * like. Threads are programs of single atomic steps. The interleaving is
 * sequentially consistent: one step at a time, in one global order. Every step
 * returns a new state, so a run can be rewound and a schedule replayed.
 */

export interface SimThreadState {
  /** Which instruction of its program the thread runs next. */
  pc: number;
  /** Finished operations. The checker limits these, or it would never end. */
  completed: number;
}

export interface SimState {
  threads: SimThreadState[];
  /** Broken rules, oldest first. A step that adds one is a bug. */
  violations: { text: string }[];
}

export interface SimOutcome<K extends string, T> {
  kind: K;
  note: string;
  goto: number;
  /** The piece of shared memory the step used, for the picture. */
  touched: T;
  /** The lines that really ran, when a branch skipped some of the instruction's own. */
  lines?: number[];
}

export interface SimInstruction<S, K extends string, T> {
  /** What the thread will do next, for its button. */
  label: string;
  /** Zero-based lines in the program's code. */
  lines: number[];
  /** Applies the operation to a private draft of the state. */
  run(draft: S, thread: number): SimOutcome<K, T>;
}

export interface SimProgram<S, K extends string, T> {
  code: readonly string[];
  instructions: SimInstruction<S, K, T>[];
}

export interface SimStep<S extends SimState, K extends string, T> {
  thread: number | null;
  kind: K | 'bug' | 'init';
  note: string;
  lines: number[];
  touched: T | null;
  violation: S['violations'][number] | null;
  state: S;
}

export interface Machine<S extends SimState, K extends string, T> {
  programOf(thread: number): SimProgram<S, K, T>;
  /** A deep enough copy that running an instruction on it leaves the original alone. */
  clone(s: S): S;
}

export const nextInstructionOf = <S extends SimState, K extends string, T>(
  m: Machine<S, K, T>,
  s: S,
  thread: number,
) => m.programOf(thread).instructions[s.threads[thread].pc];

/** Lets one thread do exactly one operation on shared memory. Never mutates its input. */
export function stepWith<S extends SimState, K extends string, T>(
  m: Machine<S, K, T>,
  s: S,
  thread: number,
): SimStep<S, K, T> {
  const draft = m.clone(s);
  const instruction = nextInstructionOf(m, s, thread);
  const outcome = instruction.run(draft, thread);
  draft.threads[thread].pc = outcome.goto;
  const violation =
    draft.violations.length > s.violations.length
      ? (draft.violations.at(-1) as S['violations'][number])
      : null;
  return {
    thread,
    kind: violation ? 'bug' : outcome.kind,
    note: violation ? violation.text : outcome.note,
    lines: outcome.lines ?? instruction.lines,
    touched: outcome.touched,
    violation,
    state: draft,
  };
}

/** Replays a schedule: a list of thread numbers, one per operation. */
export function replayWith<S extends SimState, K extends string, T>(
  m: Machine<S, K, T>,
  first: SimStep<S, K, T>,
  schedule: readonly number[],
): SimStep<S, K, T>[] {
  const steps = [first];
  for (const t of schedule) steps.push(stepWith(m, steps.at(-1)!.state, t));
  return steps;
}

export type CheckResult =
  | { kind: 'ok'; states: number }
  | { kind: 'bug'; states: number; schedule: number[] }
  | { kind: 'gave-up'; states: number };

export interface Search<S> {
  initial: S;
  threads: number;
  /** Everything that decides what can happen next. Notes and counters for show are left out. */
  key(s: S): string;
  /** False once a thread has used up its operations. */
  canRun(s: S, thread: number): boolean;
  maxStates: number;
}

/**
 * Tries every order in which the threads can run, breadth first, so the
 * schedule it returns is one of the shortest that breaks the rules.
 */
export function searchSchedules<S extends SimState, K extends string, T>(
  m: Machine<S, K, T>,
  search: Search<S>,
): CheckResult {
  interface Visit {
    state: S;
    parent: number;
    thread: number;
  }
  const visits: Visit[] = [{ state: search.initial, parent: -1, thread: -1 }];
  const seen = new Set([search.key(search.initial)]);

  for (let i = 0; i < visits.length; i++) {
    const { state } = visits[i];
    for (let t = 0; t < search.threads; t++) {
      if (!search.canRun(state, t)) continue;
      const step = stepWith(m, state, t);
      if (step.violation) {
        const schedule = [t];
        for (let j = i; visits[j].parent !== -1; j = visits[j].parent)
          schedule.unshift(visits[j].thread);
        return { kind: 'bug', states: seen.size, schedule };
      }
      const key = search.key(step.state);
      if (seen.has(key)) continue;
      if (seen.size >= search.maxStates) return { kind: 'gave-up', states: seen.size };
      seen.add(key);
      visits.push({ state: step.state, parent: i, thread: t });
    }
    // The state itself is no longer needed, only the way back to it.
    visits[i].state = undefined as unknown as S;
  }
  return { kind: 'ok', states: seen.size };
}
