import { describe, expect, it } from 'vitest';
import { MPMC, SPSC } from '@/engine/queue';
import { MAX_STEPS, newRun, parseSchedule, runReducer, scheduleOf } from './run';

const v = SPSC.variants[0];

describe('runReducer', () => {
  it('drops the old future when a thread is chosen in the past', () => {
    let run = newRun(v, [0, 0, 0, 0, 1], 'end');
    run = runReducer(run, { type: 'seek', index: 2 });
    run = runReducer(run, { type: 'thread', thread: 1 });
    expect(scheduleOf(run)).toBe('001');
    expect(run.index).toBe(3);
  });

  it('stops growing at the limit', () => {
    const full = newRun(v, Array(MAX_STEPS).fill(0), 'end');
    expect(runReducer(full, { type: 'thread', thread: 0 })).toBe(full);
  });

  it('keeps the index inside the run', () => {
    const run = newRun(v, [0, 1]);
    expect(runReducer(run, { type: 'seek', index: 99 }).index).toBe(2);
    expect(runReducer(run, { type: 'seek', index: -5 }).index).toBe(0);
  });
});

describe('parseSchedule', () => {
  it('reads a schedule and refuses threads that do not exist', () => {
    expect(parseSchedule('0101', v)).toEqual([0, 1, 0, 1]);
    expect(parseSchedule('0123', v)).toEqual([]);
    expect(parseSchedule('0123', MPMC.variants[0])).toEqual([0, 1, 2, 3]);
    expect(parseSchedule('0<1', v)).toEqual([]);
    expect(parseSchedule(null, v)).toEqual([]);
  });
});
