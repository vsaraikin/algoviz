import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { OpStep } from '@/engine/ds/ops';
import { usePlayback } from '@/lib/usePlayback';

type Cursor = { key: string; index: number | 'last-op' };

/**
 * The player for a run made of operations. `key` stands for everything the run
 * depends on; when it changes the run starts over, unless the change was an added
 * operation, which opens at that operation's first step.
 */
export function useOpsRun<S extends OpStep>(key: string, steps: readonly S[], start: number) {
  const [cursor, setCursor] = useState<Cursor>({ key, index: start });
  let index = 0;
  if (cursor.key === key) {
    if (cursor.index === 'last-op') {
      const op = steps[steps.length - 1].op;
      index = steps.findIndex((s) => s.op === op);
    } else index = Math.max(0, Math.min(cursor.index, steps.length - 1));
  }
  const seek = (i: number) => setCursor({ key, index: i });
  const canNext = index < steps.length - 1;
  const playback = usePlayback(() => {
    if (!canNext) return false;
    seek(index + 1);
    return true;
  });
  const restart = (next: string, at: 'start' | 'last-op') => {
    playback.pause();
    setCursor({ key: next, index: at === 'start' ? 0 : 'last-op' });
  };
  const seekOp = (op: number) => {
    playback.pause();
    seek(steps.findIndex((s) => s.op === op));
  };
  /** An operation's result shows once its last step has been reached. */
  const finished = (op: number) => {
    const current = steps[index].op;
    return op < current || (op === current && steps[index + 1]?.op !== op);
  };
  return { index, step: steps[index], seek, seekOp, canNext, playback, restart, finished };
}

/** The step to open a shared link at, read once: `?step=12`. */
export function useStartStep(): number {
  const [params] = useSearchParams();
  const [start] = useState(() => Math.max(0, Number.parseInt(params.get('step') ?? '0', 10) || 0));
  return start;
}

/** Writes the state on screen into the address, a moment after it stops changing. */
export function useSearchSync(search: string) {
  const [, setParams] = useSearchParams();
  useEffect(() => {
    const id = window.setTimeout(() => setParams(search, { replace: true }), 250);
    return () => window.clearTimeout(id);
  }, [search, setParams]);
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
