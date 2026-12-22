import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import { SEQLOCK, type SeqState } from './seqlock';
import type { SimState } from './sim';
import { TREIBER, walk, type StackState } from './treiber';
import {
  checkVariant,
  firstStepOf,
  replayVariant,
  stepVariant,
  type ConcurrentVariant,
} from './variant';

type AnyVariant = ConcurrentVariant<SimState, unknown>;

const all = [
  ...SEQLOCK.variants.map((v) => ({ label: `seqlock ${v.id}`, v: v as unknown as AnyVariant })),
  ...TREIBER.variants.map((v) => ({ label: `treiber ${v.id}`, v: v as unknown as AnyVariant })),
];
const correct = all.filter(({ v }) => v.correct);
const broken = all.filter(({ v }) => !v.correct);

const randomSchedule = (threads: number, seed: number, length: number) => {
  const rnd = mulberry32(seed);
  return Array.from({ length }, () => Math.floor(rnd() * threads));
};

describe('every version', () => {
  it.each(all)('$label: every instruction points at real lines', ({ v }) => {
    for (let t = 0; t < v.threads.length; t++) {
      const p = v.programOf(t);
      expect(p.code).toBe(v.code);
      for (const i of p.instructions) {
        expect(i.lines.length).toBeGreaterThan(0);
        for (const l of i.lines) expect(v.code[l]?.trim()).toBeTruthy();
      }
    }
  });

  it.each(all)('$label: a step never mutates the state it starts from', ({ v }) => {
    let s = v.initial();
    const rnd = mulberry32(7);
    for (let i = 0; i < 300; i++) {
      const before = JSON.stringify(s);
      const step = stepVariant(v, s, Math.floor(rnd() * v.threads.length));
      expect(JSON.stringify(s)).toBe(before);
      for (const l of step.lines) expect(v.code[l]?.trim()).toBeTruthy();
      s = step.state;
    }
  });

  it.each(all)('$label: the first step says where things start', ({ v }) => {
    expect(firstStepOf(v)).toMatchObject({ thread: null, kind: 'init', note: v.start });
  });
});

describe('correct versions', () => {
  it.each(correct)('$label: no schedule breaks it within the limits', ({ v }) => {
    const r = checkVariant(v);
    expect(r.kind).toBe('ok');
    expect(r.states).toBeGreaterThan(1000);
  });

  it.each(correct)('$label: long random runs never break a rule', ({ v }) => {
    for (let seed = 1; seed <= 20; seed++) {
      const steps = replayVariant(v, randomSchedule(v.threads.length, seed, 600));
      expect(steps.every((s) => !s.violation)).toBe(true);
    }
  });
});

describe('broken versions', () => {
  it.each(broken)('$label: the demo schedule ends on the bug', ({ v }) => {
    const steps = replayVariant(v, v.demo!);
    expect(steps.at(-1)!.violation).not.toBeNull();
    expect(steps.at(-1)!.kind).toBe('bug');
    expect(steps.slice(0, -1).every((s) => !s.violation)).toBe(true);
  });

  it.each(broken)('$label: the checker finds a schedule that replays to a bug', ({ v }) => {
    const r = checkVariant(v);
    if (r.kind !== 'bug') throw new Error(`expected a bug, got ${r.kind}`);
    const steps = replayVariant(v, r.schedule);
    expect(steps.at(-1)!.violation).not.toBeNull();
    expect(steps.slice(0, -1).every((s) => !s.violation)).toBe(true);
    expect(r.schedule.length).toBeLessThanOrEqual(v.demo!.length);
  });
});

describe('seqlock', () => {
  const variant = (id: string) => SEQLOCK.variants.find((v) => v.id === id)!;
  const last = (id: string, schedule: number[]) => replayVariant(variant(id), schedule).at(-1)!;

  it('every pair a correct reader returns is one the writer stored', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = replayVariant(variant('correct'), randomSchedule(3, seed, 800)).at(-1)!;
      expect(state.returned.length).toBeGreaterThan(2);
      for (const p of state.returned) expect(p.a).toBe(p.b);
    }
  });

  it('a reader that sees an odd number retries at once', () => {
    const step = last('correct', [0, 1]);
    expect(step.kind).toBe('blocked');
    expect(step.note).toContain('odd');
    expect(step.state.threads[1]).toMatchObject({ pc: 0, retries: 1 });
  });

  it('a reader overtaken by a whole write sees a new number and starts over', () => {
    const step = last('correct', [1, 1, 0, 0, 0, 0, 1, 1]);
    expect(step.kind).toBe('blocked');
    expect(step.note).toMatch(/but it was 0 before/);
    expect(step.state.returned).toEqual([]);
  });

  it('a clean read returns the pair', () => {
    const step = last('correct', [1, 1, 1, 1]);
    expect(step.state.returned).toEqual([{ by: 1, a: 0, b: 0 }]);
    expect(step.note).toContain('It returns (0, 0)');
  });

  it('each torn read says why the check missed it', () => {
    const why = (id: string) => last(id, variant(id).demo!).note;
    expect(why('no-recheck')).toContain('never looked at seq again');
    expect(why('no-odd-check')).toContain('odd, both times');
    expect(why('one-bump')).toContain('only after both writes');
    for (const id of ['no-recheck', 'no-odd-check', 'one-bump'])
      expect(why(id)).toContain('never stored that pair');
  });

  it('the one-bump writer never makes seq odd', () => {
    const { state } = replayVariant(variant('one-bump'), Array(9).fill(0)).at(-1)!;
    expect(state).toMatchObject<Partial<SeqState>>({ seq: 6, x: 3, y: 3 });
  });

  it('copying x while the writer is busy is not called safe', () => {
    expect(last('correct', [1, 0, 1]).note).not.toContain('Nobody is writing');
    expect(last('one-bump', [1, 0, 1]).note).toContain('middle of a write');
  });
});

describe('treiber stack', () => {
  const variant = (id: string) => TREIBER.variants.find((v) => v.id === id)!;
  const run = (id: string, schedule: number[]) => replayVariant(variant(id), schedule);
  const list = (s: StackState) => walk(s).nodes;

  it('a thread pops twice and pushes twice, with no one in the way', () => {
    const steps = run('tagged', Array(14).fill(0));
    const { state } = steps.at(-1)!;
    expect(state.popped.map((p) => p.item)).toEqual([
      { by: -1, n: 1 },
      { by: -1, n: 2 },
    ]);
    // The free list hands back A first, then B. The second push goes on top.
    expect(list(state)).toEqual([1, 0, 2]);
    expect(state.nodes[1].value).toEqual({ by: 0, n: 2 });
    expect(state.version).toBe(4);
  });

  it('the loser of a CAS race retries with the new head', () => {
    const steps = run('tagged', [0, 0, 1, 1, 1, 0]);
    expect(steps.at(-2)!.kind).toBe('cas');
    expect(steps.at(-1)!.kind).toBe('cas-fail');
    expect(steps.at(-1)!.state.threads[0]).toMatchObject({ old: 1, oldTag: 1, pc: 1 });
  });

  it('with a tag, the ABA schedule only makes the old CAS fail', () => {
    const v = variant('aba');
    const steps = run('tagged', v.demo!);
    expect(steps.at(-1)!.kind).toBe('cas-fail');
    expect(steps.at(-1)!.note).toContain('tag 0');
    expect(steps.every((s) => !s.violation)).toBe(true);
  });

  it('the ABA demo is real: the CAS sees A again and head lands on freed B', () => {
    const steps = run('aba', variant('aba').demo!);
    const end = steps.at(-1)!;
    expect(end.note).toContain('ABA');
    expect(end.note).toContain('use after free');
    expect(end.violation).toMatchObject({ node: 1 });
    expect(end.state.head).toBe(1);
    expect(end.state.nodes[1].free).toBe(true);
  });

  it('pop on an empty stack returns false and tries again', () => {
    const v = variant('tagged');
    let s = v.initial();
    s = { ...s, head: null, nodes: s.nodes.map((n) => ({ ...n, free: true })), free: [0, 1, 2] };
    const a = stepVariant(v, s, 0);
    const b = stepVariant(v, a.state, 0);
    expect(b.kind).toBe('blocked');
    expect(b.note).toContain('empty');
    expect(b.state.threads[0].pc).toBe(0);
  });

  it('every item is accounted for in long random runs of the tagged stack', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = run('tagged', randomSchedule(2, seed, 600)).at(-1)!;
      const reachable = list(state).length;
      const free = state.free.length;
      const held = state.threads.filter((t) => t.node !== null || t.pc === 3).length;
      expect(reachable + free + held).toBe(3);
      expect(new Set(state.free).size).toBe(free);
    }
  });
});
