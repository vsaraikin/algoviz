import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import { access, newCache } from './cache';
import { checkAllSchedules, limitsFor } from './checker';
import { initialState, MPMC, replay, SPSC, stepThread, type QueueVariant } from './index';

const all = [...SPSC.variants, ...MPMC.variants].map((v, i) => ({
  label: `${i < SPSC.variants.length ? 'SPSC' : 'MPMC'} ${v.id}`,
  v,
}));
const correct = all.filter(({ v }) => v.correct);
const broken = all.filter(({ v }) => !v.correct);

const randomRun = (v: QueueVariant, seed: number, length: number) => {
  const rnd = mulberry32(seed);
  return replay(
    v,
    Array.from({ length }, () => Math.floor(rnd() * v.threads.length)),
  );
};

describe('every variant', () => {
  it.each(all)('$label: code line numbers exist', ({ v }) => {
    for (const p of [v.producer, v.consumer])
      for (const i of p.instructions) for (const l of i.lines) expect(p.code[l]).toBeTruthy();
  });

  it.each(all)('$label: a step never mutates the state it starts from', ({ v }) => {
    let s = initialState(v);
    const rnd = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      const before = JSON.stringify(s);
      const next = stepThread(v, s, Math.floor(rnd() * v.threads.length)).state;
      expect(JSON.stringify(s)).toBe(before);
      s = next;
    }
  });
});

describe('correct queues', () => {
  it.each(correct)('$label: no schedule breaks it within the limits', ({ v }) => {
    const r = checkAllSchedules(v.checkWith ?? v, limitsFor(v));
    expect(r.kind).toBe('ok');
    expect(r.states).toBeGreaterThan(100);
  });

  it.each(correct)('$label: long random runs deliver every item once, in order', ({ v }) => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = randomRun(v, seed, 1000).at(-1)!;
      expect(state.violations).toEqual([]);
      expect(state.delivered.length).toBeGreaterThan(20);
      const names = state.delivered.map((d) => `${d.item!.by}:${d.item!.n}`);
      expect(new Set(names).size).toBe(names.length);
      if (v.threads.filter((t) => t.role === 'consumer').length === 1) {
        const ns = state.delivered.map((d) => d.item!.n);
        expect(ns).toEqual(ns.map((_, i) => i + 1));
      }
    }
  });

  it('SPSC reports full after four pushes', () => {
    const steps = replay(SPSC.variants[0], Array(18).fill(0));
    expect(steps.at(-1)!.kind).toBe('blocked');
    expect(steps.at(-1)!.state.tail).toBe(4);
  });

  it('MPMC: the loser of a CAS race retries with the new index', () => {
    const steps = replay(MPMC.variants[0], [0, 1, 0, 1, 0, 1]);
    expect(steps[5].kind).toBe('cas');
    expect(steps[6].kind).toBe('cas-fail');
    expect(steps[6].state.threads[1]).toMatchObject({ pos: 1, pc: 1 });
  });
});

describe('broken queues', () => {
  it.each(broken)('$label: the demo schedule shows the bug', ({ v }) => {
    const steps = replay(v, v.demo!);
    expect(steps.some((s) => s.violation)).toBe(true);
  });

  it.each(broken)('$label: the checker finds a schedule that replays to a bug', ({ v }) => {
    const r = checkAllSchedules(v, limitsFor(v));
    if (r.kind !== 'bug') throw new Error(`expected a bug, got ${r.kind}`);
    const steps = replay(v, r.schedule);
    expect(steps.at(-1)!.violation).not.toBeNull();
    expect(steps.slice(0, -1).every((s) => !s.violation)).toBe(true);
  });

  it('the ABA demo is a real ABA: the CAS sees an index that left and came back', () => {
    const v = MPMC.variants.find((x) => x.id === 'aba')!;
    const steps = replay(v, v.demo!);
    expect(steps.at(-2)!.note).toContain('ABA');
    expect(steps.at(-1)!.violation?.kind).toBe('lost');
  });
});

it('the check of the correct MPMC reaches the second lap: it catches a wrong number for it', () => {
  const small = MPMC.variants[0].checkWith!;
  const publish = small.consumer.instructions[4];
  const mutant: QueueVariant = {
    ...small,
    consumer: {
      ...small.consumer,
      instructions: small.consumer.instructions.with(4, {
        ...publish,
        run(s, t) {
          const out = publish.run(s, t);
          s.cells[out.touched as number].seq++;
          return out;
        },
      }),
    },
  };
  expect(checkAllSchedules(mutant, limitsFor(mutant)).kind).toBe('bug');
});

describe('notes and highlights tell the truth', () => {
  const x = (thread: number, count: number) => Array<number>(count).fill(thread);
  const last = (v: QueueVariant, schedule: number[]) => replay(v, schedule).at(-1)!;
  const mpmc = (id: string) => MPMC.variants.find((v) => v.id === id)!;
  const spsc = (id: string) => SPSC.variants.find((v) => v.id === id)!;

  it('an ABA that does no harm is not called a mistake', () => {
    const step = last(mpmc('aba'), [0, ...x(1, 5), ...x(2, 5), ...x(1, 5), ...x(2, 5), 0, 0]);
    expect(step.kind).toBe('cas');
    expect(step.note).toContain('no harm');
  });

  it('push explains a cell that is read but not released', () => {
    const step = last(mpmc('correct'), [...x(0, 20), ...x(2, 4), 0, 0]);
    expect(step.note).toContain('has not released the cell yet');
  });

  it('pop explains a cell that is claimed but not written', () => {
    const step = last(mpmc('correct'), [...x(0, 3), ...x(1, 5), 2, 2]);
    expect(step.note).toContain('is not done yet');
  });

  it('CAS alone does not promise the cell when cells have no numbers', () => {
    const steps = replay(mpmc('no-seq'), [...x(0, 16), 2, 2, 2, 0, 0, 0]);
    expect(steps.at(-1)!.kind).toBe('cas');
    expect(steps.at(-1)!.note).not.toContain('nobody else');
  });

  it('a consumer that is misled only believes the cell is ready', () => {
    expect(last(spsc('early-publish'), [0, 0, 0, 1, 1]).note).toContain('it believes');
  });

  it('the second producer sees that tail did not move', () => {
    expect(last(spsc('two-producers'), [0, 1, 0, 1, 0, 1, 0, 1]).note).toContain('already');
  });

  it('highlights only the branch that ran', () => {
    const text = (id: string, schedule: number[]) => {
      const v = mpmc(id);
      return last(v, schedule).lines.map((l) => v.producer.code[l].trim());
    };
    expect(text('aba', [0, 0])).not.toContain('return false;');
    expect(text('correct', [0, 1, 0, 1, 0, 1])).not.toContain('break;');
    expect(text('correct', [0, 0, 0])).toContain('break;');
  });
});

describe('cache model', () => {
  it('a write takes the line away from everyone else', () => {
    const c = newCache(1, 2);
    access(c, 0, 0, 'read');
    access(c, 0, 1, 'read');
    expect(c.lines[0]).toEqual(['S', 'S']);
    access(c, 0, 0, 'write');
    expect(c.lines[0]).toEqual(['M', 'I']);
    access(c, 0, 1, 'read');
    expect(c.lines[0]).toEqual(['S', 'S']);
    expect(c.misses).toEqual([1, 2]);
  });

  it.each(correct)('$label: separate lines never cost more misses', ({ v }) => {
    for (let seed = 1; seed <= 20; seed++) {
      const { packed, padded } = randomRun(v, seed, 400).at(-1)!.state;
      const sum = (m: number[]) => m.reduce((a, b) => a + b, 0);
      // Two lines mean one extra cold miss per thread, hence the allowance.
      expect(sum(padded.misses)).toBeLessThanOrEqual(sum(packed.misses) + v.threads.length);
    }
  });
});
